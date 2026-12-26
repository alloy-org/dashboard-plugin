// Synchronize cross-device planning preferences independently of layout and widget data.
import { SETTING_KEYS } from "constants/settings";
import { recordStartup } from "dashboard-startup";
import { persistPrunedMatchScores } from "plan-wizard/stack-rank/project-match-scores";
import { pluginSettings, updatePluginSetting } from "plugin-data";
import { useEffect, useState } from "react";
import { logIfEnabled } from "util/log";
import { persistPromotedQuarterlyPlanToggles } from "util/quarterly-plan-toggles";

const SCORES = SETTING_KEYS.PROJECT_MATCH_SCORES;
const TOGGLES = SETTING_KEYS.QUARTERLY_PLAN_TOGGLES;

// ----------------------------------------------------------------------------------------------
// @desc Refresh once after init. Ignore each late preference independently if a local edit already changed it.
//   Promotion needs the plan note identities, so wait for Planning's lookup without delaying its render.
// @param {object} options - { app, domainUuid, enabled, quarterlyPlans }.
// @returns {string|null} The latest synchronized toggles for a mounted Planning widget.
export default function usePlanningPreferences({ app, domainUuid, enabled, quarterlyPlans }) {
  const [synced, setSynced] = useState(false);
  const [toggles, setToggles] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const before = { ...pluginSettings() };
    recordStartup("settings refresh started");
    Promise.resolve().then(() => app.refreshDashboardSettings()).then(latest => {
      if (!active || !latest || latest.embedCallFailed) return;
      for (const key of [SCORES, TOGGLES]) {
        if (latest[key] != null && pluginSettings()[key] === before[key]) updatePluginSetting(key, latest[key]);
      }
      const rawSetting = pluginSettings()[SCORES];
      persistPrunedMatchScores(app, { rawSetting }).then(value => {
        if (active && pluginSettings()[SCORES] === rawSetting) updatePluginSetting(SCORES, value);
      });
    }).catch(error => logIfEnabled("[dashboard] settings refresh failed", error?.message)).finally(() => {
      if (active) {
        setToggles(pluginSettings()[TOGGLES]);
        setSynced(true);
      }
      recordStartup("settings refresh settled");
    });
    return () => { active = false; };
  }, [app, enabled]);

  useEffect(() => {
    if (!synced || !quarterlyPlans) return undefined;
    let active = true;
    const plans = [quarterlyPlans.current, quarterlyPlans.next];
    const rawSetting = pluginSettings()[TOGGLES];
    persistPromotedQuarterlyPlanToggles(app, { domainUuid, plans, rawSetting }).then(value => {
      if (!active || pluginSettings()[TOGGLES] !== rawSetting) return;
      updatePluginSetting(TOGGLES, value);
      setToggles(value);
    });
    return () => { active = false; };
  }, [app, domainUuid, quarterlyPlans, synced]);
  return toggles;
}
