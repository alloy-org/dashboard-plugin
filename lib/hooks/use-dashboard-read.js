// Share one foreground read per data source across mounted Dashboard cells.
import { recordStartup } from "dashboard-startup";
import { useEffect, useState } from "react";
import { captureDashboardException } from "util/sentry-reporting";

const READ_TIMEOUT_MILLISECONDS = 30000;

// ----------------------------------------------------------------------------------------------
// @desc Admit a visible data request independently of maintenance. A stalled host cannot retain a read permit
//   forever. Unscheduled embeds use the same read and timeout without requiring a browser work driver.
// @param {object} options - Stable request key, operation, diagnostic label and optional Dashboard runtime.
// @returns {Promise<*>} Host result, or a rejection on timeout, cancellation, or failure.
export async function dashboardRead({ key, operation, type, work }) {
  const scheduler = work?.mountCoordinator && work.runtime.scheduler;
  const run = async () => {
    recordStartup(`${ type } started`);
    let timer;
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`${ type } timed out`)), READ_TIMEOUT_MILLISECONDS);
    });
    try {
      const value = await Promise.race([operation(), timeout]);
      if (value?.embedCallFailed) throw new Error(value.error || `${ type } failed`);
      return value;
    } finally {
      clearTimeout(timer);
      recordStartup(`${ type } settled`);
    }
  };
  if (!scheduler) return run();
  const outcome = await scheduler.enqueue({ category: "foregroundData", key, resource: "appRead", run, scopeKey: null, type });
  if (outcome.status !== "completed") throw outcome.error || new Error(outcome.status);
  return outcome.result;
}

// ----------------------------------------------------------------------------------------------
// @desc Load once for a requested identity and ignore results after cancellation, domain change or unmount.
//   A null identity disables the read. The caller includes all inputs that change the result in the identity.
// @param {string|null} identity - Data scope, for example a domain UUID or the first day of a calendar week.
// @param {Function} operation - Reads the requested value.
// @param {string} type - Stable diagnostic label.
// @param {object|null} work - Dashboard work runtime.
// @returns {object} { error, retry, value }. A null value without an error means still waiting.
export function useDashboardRead(identity, operation, type, work) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const key = identity === null ? null : `${ type }:${ identity }:${ attempt }`;
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    dashboardRead({ key, operation, type, work }).then(value => {
      if (active) setResult({ key, value });
    }, error => {
      if (!active) return;
      captureDashboardException(error, { action: type, source: "widget-data" });
      setResult({ error, key });
    });
    return () => {
      active = false;
      if (work?.mountCoordinator) work.runtime.scheduler.cancel(key);
    };
  }, [key, work]);
  const current = result?.key === key ? result : null;
  return { error: current?.error, retry: () => setAttempt(previous => previous + 1), value: current?.value ?? null };
}
