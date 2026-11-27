// A small invented case for test/decisions-model-eval-live.test.js, shaped like the duration requests the Dashboard
// sends, so the evaluation runs before any real request has been captured. Its tasks and terms are made up; captured
// cases, which hold a real notebook's text, live in the git-ignored notes/decisions-model-eval/cases instead.

const DURATION_CRITERIA = { 30: "30 minutes", 60: "60 minutes", 90: "90 minutes", 120: "120 minutes", 180: "180 minutes",
  240: "240 minutes", 300: "300 minutes" };

// ----------------------------------------------------------------------------------------------
// @desc The duration question the Dashboard asks about one task, under that task's question name.
// @param {string} questionName - Such as "duration_1".
// @returns {object} A choice question.
function durationQuestion(questionName) {
  return { criteria: DURATION_CRITERIA, instructions: `How many minutes should ${ questionName } conservatively take to complete? `
    + "Use its task text, note name, hierarchical tags, parent task text, and the user's terms dictionary. Estimate the whole "
    + "task, including reasonable preparation and checking. Allow a realistic buffer; when uncertain between choices, prefer the "
    + "longer one. Choose 300 for work likely to exceed five hours.", type: "choice" };
}

// Each entry: [task text, note name, hierarchical tags, labeled minutes].
const INVENTED_TASKS = [
  ["Email the landlord to confirm the move-out inspection time", "Apartment move", ["todo/personal/chore"], "30"],
  ["Renew passport: fill in the form, get photos taken, and mail the application", "Travel prep", ["todo/personal"], "120"],
  ["Write the quarterly investor update covering revenue, hiring, and roadmap", "Investor relations", ["todo/work/finance"], "180"],
  ["Fix the flaky checkout test that fails when the clock crosses midnight", "Storefront bugs", ["todo/work/engineering"], "120"],
  ["Migrate the billing service from the legacy payment gateway to Stripe", "Storefront roadmap", ["todo/work/engineering"], "300"],
  ["Invite Sam to the Saturday climbing session", "Friend activity ideas", ["todo/personal/friends"], "30"],
  ["Draft three interview questions for the onboarding research calls", "Onboarding research", ["todo/work/research"], "60"],
  ["Review the Q3 Storefront analytics dashboard and note the two biggest drop-off steps", "Storefront roadmap",
    ["todo/work/analytics"], "90"],
];

const questionEntries = INVENTED_TASKS.map((task, index) => [`duration_${ index + 1 }`, durationQuestion(`duration_${ index + 1 }`)]);
const taskEntries = INVENTED_TASKS.map(([taskText, noteName, hierarchicalTags], index) => [`duration_${ index + 1 }`,
  { hierarchicalTags, noteName, parentTaskText: null, taskText }]);
const labelEntries = INVENTED_TASKS.map((task, index) => [`duration_${ index + 1 }`, task[3]]);

export const DECISIONS_MODEL_EVAL_CASES = [{
  labels: Object.fromEntries(labelEntries),
  name: "invented-durations",
  questions: Object.fromEntries(questionEntries),
  state: { tasks: Object.fromEntries(taskEntries), userTermsDictionary: {
    Storefront: "Storefront is the user's e-commerce web app, a Rails monolith with a React checkout.",
    Stripe: "The payment processor Storefront is moving to from its legacy gateway.",
  } },
}];
