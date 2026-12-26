// Keeps the dashboard's Task Domain list and selection, cached in the `dashboard_task_domains` setting as
// { domains, lastRetrieved, selectedDomainUuid }.
// The host reads only the local selection. The embed refreshes expired entries after the grid is visible.
import { SETTING_KEYS, TASK_DOMAIN_STALE_MS } from "constants/settings";
import { pluginSettings, updatePluginSetting } from "plugin-data";
import { logIfEnabled } from "util/log";
import { defaultDomainUuid } from "util/task-domain-utility";

// ----------------------------------------------------------------------------------------------
// @desc Validate a saved selection without consulting the host. An expired label can still appear in the toolbar.
// @param {string} rawSetting - Serialized domain cache.
// @returns {object} Domain list, active id, and whether discovery is required.
export function cachedTaskDomains(rawSetting) {
  const stored = _storedTaskDomainsFromSetting(rawSetting);
  const domains = _domainsFromResponse(stored.domains);
  const selected = domains.find(domain => domain.uuid === stored.selectedDomainUuid);
  const needsDomainRefresh = !selected || !stored.lastRetrieved || Date.now() - stored.lastRetrieved > TASK_DOMAIN_STALE_MS;
  return { domains, needsDomainRefresh, selectedDomainUuid: selected?.uuid || null };
}

// ----------------------------------------------------------------------------------------------
// @desc Re-read the domain list from Amplenote whatever the cache's age. getTaskDomains() can throw or resolve to an
//   error object instead of an array when the host fails; the previously stored domains are then kept rather than
//   wiped, which a user pressing refresh on a bad connection would otherwise lose.
// @param {Object} app - Amplenote app interface (embed-side)
// @returns {Promise<{ activeTaskDomain: string|null, domains: Array<Object> }>}
export async function refreshTaskDomains(app) {
  logIfEnabled('[refreshTaskDomains] Starting domain refresh');
  const storedDomains = _storedTaskDomainsFromSetting(pluginSettings()[SETTING_KEYS.TASK_DOMAINS]);

  let domainsResponse = null;
  let timer;
  try {
    const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(null), 30000); });
    domainsResponse = await Promise.race([app.getTaskDomains(), timeout]);
  } catch (error) {
    logIfEnabled('[refreshTaskDomains] getTaskDomains() threw', error);
  } finally {
    clearTimeout(timer);
  }

  if (Array.isArray(domainsResponse)) {
    storedDomains.domains = domainsResponse;
    storedDomains.lastRetrieved = Date.now();
  } else {
    logIfEnabled('[refreshTaskDomains] API returned no usable domains; keeping previously stored domains');
  }
  _selectDefaultDomainUnlessPresent(storedDomains);

  const serialized = JSON.stringify(storedDomains);
  updatePluginSetting(SETTING_KEYS.TASK_DOMAINS, serialized);
  Promise.resolve().then(() => app.setSetting(SETTING_KEYS.TASK_DOMAINS, serialized))
    .catch(error => logIfEnabled("[taskDomains] cache write failed", error?.message));
  return { activeTaskDomain: storedDomains.selectedDomainUuid, domains: storedDomains.domains };
}

// ----------------------------------------------------------------------------------------------
// @desc Change the selection only. Mounted widgets request the data for their new scope independently.
// @param {object} app - Embed app.
// @param {string} domainUuid - Selected domain.
// @returns {Promise<object>} The newly selected id.
export async function switchTaskDomain(app, domainUuid) {
  const storedDomains = _storedTaskDomainsFromSetting(pluginSettings()[SETTING_KEYS.TASK_DOMAINS]);
  storedDomains.selectedDomainUuid = domainUuid;
  const serialized = JSON.stringify(storedDomains);
  await app.setSetting(SETTING_KEYS.TASK_DOMAINS, serialized);
  updatePluginSetting(SETTING_KEYS.TASK_DOMAINS, serialized);
  return { activeTaskDomain: domainUuid };
}

// ----------------------------------------------------------------------------------------------
// @desc Keep the calendar connection flag, name and uuid of each domain getTaskDomains() returned; a non-array response yields none.
// @returns {Array<{ name: string, uuid: string }>}
function _domainsFromResponse(domainsResponse) {
  const domainsWithUuid = (Array.isArray(domainsResponse) ? domainsResponse : []).filter(domain => domain && domain.uuid);
  const namedDomains = domainsWithUuid.map(domain => ({ hasConnectedCalendar: domain.hasConnectedCalendar, name: domain.name, uuid: domain.uuid }));
  return namedDomains;
}

// ----------------------------------------------------------------------------------------------
// @desc Replace a selection that is missing, or names a domain no longer in the list, with the default domain.
// @param {Object} storedDomains - The stored setting, mutated in place
function _selectDefaultDomainUnlessPresent(storedDomains) {
  const domains = _domainsFromResponse(storedDomains.domains);
  storedDomains.domains = domains;
  const selectedStillExists = storedDomains.selectedDomainUuid && domains.some(domain => domain.uuid === storedDomains.selectedDomainUuid);
  if (selectedStillExists) return;

  logIfEnabled(`[taskDomains] selection ${ storedDomains.selectedDomainUuid } is not among ${ domains.length } domains; picking the default`);
  storedDomains.selectedDomainUuid = defaultDomainUuid(domains);
}

// ----------------------------------------------------------------------------------------------
// @desc Parse the stored Task Domain setting; an absent or corrupt value starts from an empty object.
// @param {string|undefined} rawSetting - The setting's JSON
// @returns {Object} { domains?, lastRetrieved?, selectedDomainUuid? }
function _storedTaskDomainsFromSetting(rawSetting) {
  try {
    const parsed = rawSetting ? JSON.parse(rawSetting) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    logIfEnabled('[taskDomains] stored task-domains setting did not parse');
    return {};
  }
}
