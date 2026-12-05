// Read a quarter's projects from the project task store and the live plan, and write a pass's result into one
// project's store section. Every project handed out is the caller's own instance, sharing no collection with another
// caller's. A result is applied to the project as the store holds it at the moment of writing, not to the copy the
// pass began with, so two passes changing different fields of one project both keep their changes. Results go through
// the app's buffered note store, which batches them into occasional writes while the Dashboard defers writes, and
// applies them again to the store as it then stands.
import { quarterlyProgressProjects } from "project-progress-model";
import { projectTaskStoreAdapter, projectTaskStoreNoteName, readCollectedProjectTasks,
  sameProjectSection } from "dashboard/project-tasks/project-task-store";
import QuarterProject from "quarter-project";
import SuggestionShownStore from "dashboard/suggestions/suggestion-shown-store";
import BufferedNoteStore from "dashboard/work-queue/buffered-note-store";
import DashboardNoteWriter from "dashboard/work-queue/dashboard-note-writer";

// ----------------------------------------------------------------------------------------------
// @desc Reads QuarterProjects and commits results to the project task store through one serialized note writer.
export default class QuarterProjectRepository {
  app; // {object} Host-compatible Amplenote API.
  noteStore; // {BufferedNoteStore} Applies results to the store note, batching the writes while they are deferred.
  noteWriter; // {DashboardNoteWriter} Serializes each store note's read-then-write updates.

  // ----------------------------------------------------------------------------------------------
  // @desc Construct a repository over an app interface, sharing that interface's note writer and buffered note store
  //   unless given others.
  // @param {object} options - { app, noteStore, noteWriter }.
  constructor({ app, noteStore = BufferedNoteStore.forApp(app), noteWriter = DashboardNoteWriter.forApp(app) }) {
    Object.assign(this, { app, noteStore, noteWriter });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Apply one pass's result to a project and write its store section. Once the store note's earlier updates
  //   finish, the project is read fresh from the store and `apply` changes it through its setters, so fields the pass
  //   does not set keep whatever another pass wrote in the meantime. A pass that derived the project from the live plan
  //   passes it as sourceProject: its plan-owned fields and identity are written, with the store-owned fields taken
  //   from the fresh read. Without one, a project the store does not hold yet starts from its summary and UUID. The
  //   written project's output revision advances only when the result changed something its readers consume. While
  //   writes are deferred, the result is returned once the change is kept, and `apply` runs again on the project as the
  //   store holds it when the batch is written, so it must depend only on the project it is given.
  // @param {object} scope - Resolved plan scope.
  // @param {object} options - An object with the following properties:
  //   - {function} apply - Receives the project to write and changes it through its setters; setActive(false) moves
  //     its section beneath "Past projects", and a project new to the store starts active
  //   - {string} [projectUuid] - Project to write; defaults to sourceProject's UUID
  //   - {QuarterProject|null} [sourceProject=null] - Project whose plan-owned fields are authoritative
  //   - {string} [summary] - Summary for a project new to the store; defaults to sourceProject's
  // @returns {Promise<QuarterProject>} A detached copy of the project as written.
  async applyResult(scope, { apply, projectUuid = null, sourceProject = null, summary = null }) {
    const uuid = projectUuid || sourceProject?.uuid;
    if (!uuid) throw new Error("A project result needs the project's uuid");
    const change = state => {
      const stored = state.projects.get(uuid) || null;
      const previous = stored ? stored.detachedCopy() : null;
      const project = _writeTarget({ sourceProject, stored: previous?.detachedCopy() || null, summary: summary || sourceProject?.summary, uuid });
      apply(project);
      project.advanceProjectRevision(previous);
      const result = project.detachedCopy();
      if (sameProjectSection(stored, project)) return { result, state };
      const projects = new Map(state.projects);
      projects.set(uuid, project);
      return { result, state: { ...state, projects } };
    };
    return this.noteStore.change(projectTaskStoreNoteName(scope), projectTaskStoreAdapter(scope), change);
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Record the user's decisions on generated ideas they were shown, each on the project holding the idea. A
  //   decision naming a project the store does not hold is skipped, since there is no idea there to decide.
  // @param {object} scope - Resolved plan scope.
  // @param {object} options - { decidedAt, decisions }: decisions are { acceptedTaskUuid, ideaId, projectUuid, status },
  //   as QuarterProject#decideIdeas takes them.
  // @returns {Promise<number>} How many ideas changed.
  async decideIdeas(scope, { decidedAt, decisions }) {
    const storedUuids = new Set((await this.readStored(scope, { includeInactive: true })).map(project => project.uuid));
    const decisionsByProject = new Map();
    for (const decision of decisions || []) {
      if (!decision?.ideaId || !storedUuids.has(decision.projectUuid)) continue;
      decisionsByProject.set(decision.projectUuid, [...(decisionsByProject.get(decision.projectUuid) || []), decision]);
    }
    let changedCount = 0;
    for (const [projectUuid, projectDecisions] of decisionsByProject) {
      let projectChangedCount = 0;
      await this.applyResult(scope, { apply: project => { projectChangedCount = project.decideIdeas(projectDecisions, decidedAt); },
        projectUuid });
      changedCount += projectChangedCount;
    }
    return changedCount;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Read the quarter's live projects, from the Vision Guide and the quarterly plan note, joined to what the store
  //   holds for each. The live projects and the stored ones share no collections, so either can be changed freely.
  // @param {object} scope - Resolved plan scope.
  // @param {object} [options] - { guide = null, includeInactive = false, quarterlyContent = "" }. includeInactive also
  //   returns the store's Past projects among storedProjects.
  // @returns {Promise<object>} { projects, storedProjects }: live QuarterProjects, and the store's own QuarterProjects.
  async readMany(scope, { guide = null, includeInactive = false, quarterlyContent = "" } = {}) {
    const storedProjects = await this.readStored(scope, { includeInactive });
    const previousProjects = storedProjects.map(project => project.detachedCopy());
    const projects = quarterlyProgressProjects({ guide, previousProjects, quarterlyContent, scope });
    return { projects, storedProjects };
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Read one project as the store holds it, whether active or past.
  // @param {object} scope - Resolved plan scope.
  // @param {string} projectUuid - Project to read.
  // @returns {Promise<QuarterProject|null>} The stored project, or null when the store does not hold it.
  async readOne(scope, projectUuid) {
    const storedProjects = await this.readStored(scope, { includeInactive: true });
    return storedProjects.find(project => project.uuid === projectUuid) || null;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Read the projects the store holds, without creating the store. The notes list is brought up to date first,
  //   so a pass about to spend provider requests starts from the store as other devices left it. Each call parses the
  //   note afresh, so every caller receives its own instances.
  // @param {object} scope - Resolved plan scope.
  // @param {object} [options] - { includeInactive = false }: true also returns Past projects, each with isActive false.
  // @returns {Promise<Array<QuarterProject>>} Stored projects, empty when the store does not exist yet.
  async readStored(scope, { includeInactive = false } = {}) {
    await this.noteWriter.refreshNotesList();
    return readCollectedProjectTasks(this.app, scope, { includeInactive });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Record the shown task UUIDs and idea IDs as shown at shownAt, in one write to the domain's small shown
  //   suggestions note (see SuggestionShownStore), so recording a showing never reads or rewrites the store note.
  // @param {object} scope - Resolved plan scope.
  // @param {object} options - { shownAt, suggestions } where suggestions are { ideaId?, projectUuid, summary,
  //   taskUuid? }, an idea not yet a task naming its ideaId.
  // @returns {Promise<void>}
  async recordShownTasks(scope, { shownAt, suggestions }) {
    const { ideaIds, taskUuids } = _shownIdentities(suggestions);
    const stampedAt = shownAt || new Date().toISOString();
    await new SuggestionShownStore({ app: this.app, noteWriter: this.noteWriter }).record(scope.domainUuid || null,
      { ideaIds, shownAt: stampedAt, taskUuids });
  }
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc The distinct task UUIDs and idea IDs among shown suggestions. A suggestion naming a task is recorded as that
//   task; entries missing a project, or naming neither a task nor an idea, are skipped.
// @param {Array<object>} suggestions - { ideaId?, projectUuid, summary, taskUuid? }.
// @returns {object} { ideaIds, taskUuids }.
function _shownIdentities(suggestions) {
  const identified = (suggestions || []).filter(suggestion => suggestion?.projectUuid && (suggestion.taskUuid || suggestion.ideaId));
  const taskUuids = [...new Set(identified.filter(suggestion => suggestion.taskUuid).map(suggestion => suggestion.taskUuid))];
  const ideaIds = [...new Set(identified.filter(suggestion => !suggestion.taskUuid).map(suggestion => suggestion.ideaId))];
  return { ideaIds, taskUuids };
}

// ----------------------------------------------------------------------------------------------
// @desc Choose the project a result is applied to: a copy of the source project carrying the store's fields when one
//   was given, else the freshly read stored project, else a new project with only its identity.
// @param {object} options - { sourceProject, stored, summary, uuid }.
// @returns {QuarterProject} A project no other caller holds.
function _writeTarget({ sourceProject, stored, summary, uuid }) {
  if (sourceProject) {
    const project = sourceProject.detachedCopy();
    if (stored) project.adoptStoreFields(stored);
    return project;
  }
  return stored || new QuarterProject({ summary: summary || "Untitled project", uuid });
}
