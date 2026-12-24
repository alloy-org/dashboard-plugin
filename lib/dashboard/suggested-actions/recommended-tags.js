// Generally recommended tags: a starter set of tag hierarchies offered to a notebook that has few tags of its own, so
// a note can be filed under a sensible new tag rather than the least bad of a handful of existing ones. Each is rated
// against a note like a catalog tag, but judged by its description, since no notes are filed under it yet. A
// recommended tag the user already has, under its own name or an alternate one, is left out.
import { lineageFromTag } from "dashboard/suggested-actions/tag-catalog";

// Catalogs with fewer tags than this are rated together with the recommended tags.
export const RECOMMENDED_TAGS_CATALOG_LIMIT = 100;
// daily-jots is left out: the host applies it on its own, and the catalog excludes it for that reason.
export const GENERALLY_RECOMMENDED_TAGS = Object.freeze([
  { alternateNames: [], description: "What have you learned from your readings?", text: "book-notes" },
  { alternateNames: [], description: "A key component of every life: what do you want to accomplish in a country? On "
    + "vacation? In the city/town you live?", text: "bucket-lists" },
  { alternateNames: ["biz"], description: "Captures business ideas, investments, and potentially an entrepreneurial side "
    + "hustle.", text: "business" },
  { alternateNames: [], description: "The single, most-trusted \"main note\" on a subject, among clusters of notes around "
    + "it; also the notes you expect to return to over the course of time.", text: "canonical" },
  { alternateNames: [], description: "A life well-lived succeeds at anticipating what will delight your closest friends "
    + "and family.", text: "gift-lists" },
  { alternateNames: [], description: "Packing lists for holidays and trips: what you intend to act upon in the future.",
    text: "holiday-packing-lists" },
  { alternateNames: [], description: "Personal writing, when personal notes are not the main use case: sub-tags like "
    + "me/blogs, me/essays, me/journal, me/email.", text: "me" },
  { alternateNames: [], description: "Topics for upcoming meetings, and takeaways and todos from completed meetings.",
    text: "meetings" },
  { alternateNames: ["pkm"], description: "A personal knowledge management system, so you don't forget people with whom "
    + "you once had a strong connection.", text: "people" },
  { alternateNames: [], description: "Personal finance: a common topic to build notes and tasks on top of.",
    text: "personal-finance" },
  { alternateNames: [], description: "Recipes: a good base folder to build from for foodies.", text: "recipes" },
  { alternateNames: [], description: "Notes shared with others, especially around projects whose notes are shared.",
    text: "shared" },
  { alternateNames: [], description: "Notes that contain tasks that should actively be worked on.", text: "todo" },
  { alternateNames: [], description: "Content generated planning for, or writing during, travel.", text: "travel" },
  { alternateNames: ["links"], description: "Notes featuring websites or stories recently learned from.", text: "weblinks" },
  { alternateNames: [], description: "Work life, kept within a single tag hierarchy.", text: "work-job" },
  { alternateNames: [], description: "Capturing exercise and workout progress.", text: "workouts-exercise" },
]);

// ----------------------------------------------------------------------------------------------
// @desc The tags to rate a note against: the catalog, followed by each generally recommended tag the catalog does not
//   already hold under its name or an alternate one, when the catalog has fewer than RECOMMENDED_TAGS_CATALOG_LIMIT
//   tags. A recommended tag is marked isNewTag, since applying it creates the tag.
// @param {Array<object>} catalogTags - Catalog entries, as tagCatalogFromNoteHandles builds them.
// @param {object} [options] - { recommendedTags = GENERALLY_RECOMMENDED_TAGS }.
// @returns {Array<object>} The catalog entries, then { description, exampleNoteNames: [], isNewTag: true, noteCount: 0,
//   text } for each recommended tag added.
export function catalogTagsWithRecommendedTags(catalogTags, { recommendedTags = GENERALLY_RECOMMENDED_TAGS } = {}) {
  if (catalogTags.length >= RECOMMENDED_TAGS_CATALOG_LIMIT) return catalogTags;
  const existingTags = new Set(catalogTags.flatMap(entry => lineageFromTag(entry.text)));
  const missingTags = recommendedTags.filter(({ alternateNames, text }) => ![text, ...alternateNames].some(name => existingTags.has(name)));
  const newTagEntries = missingTags.map(({ description, text }) => ({ description, exampleNoteNames: [], isNewTag: true, noteCount: 0, text }));
  return [...catalogTags, ...newTagEntries];
}
