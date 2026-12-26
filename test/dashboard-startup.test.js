// Exercise the HTML preview boundary and the timing entries available to a late-mounted Debug Console.
import { jest } from "@jest/globals";
import { beginDashboardStartup, enableStartupLogging, recordStartup } from "dashboard-startup";
import plugin from "plugin";
import { getLogBuffer, setLoggingEnabled } from "util/log";

afterEach(() => {
  setLoggingEnabled(false);
  jest.restoreAllMocks();
});

// ----------------------------------------------------------------------------------------------
// @desc A saved label cannot end the script or leak neighboring settings and widget options.
it("embeds the saved geometry and safely encodes the domain without credentials", async () => {
  const name = "</script><script>throw 1</script>";
  const cell = { gridWidthSize: 2, settings: { password: "private-option" }, widgetId: "planning" };
  const settings = { "OpenAI API Key": "private-provider", dashboard_elements: JSON.stringify([cell]),
    dashboard_task_domains: JSON.stringify({ domains: [{ name, uuid: "d" }], selectedDomainUuid: "d" }) };
  const html = await plugin.renderEmbed({ settings });
  const preview = new DOMParser().parseFromString(html, "text/html").getElementById("dashboard-preview");
  expect(JSON.parse(preview.textContent)).toMatchObject({ components: [{ gridWidthSize: 2, widgetId: "planning" }], domainName: name });
  expect(html).not.toMatch(/private-option|private-provider|<script>throw 1/);
});

// ----------------------------------------------------------------------------------------------
// @desc Preserve each original offset across an unresolved preference, including the time waiting for init.
it.each([true, false])("buffers only startup timings until logging is known (%s)", enabled => {
  const clock = jest.spyOn(Date, "now").mockReturnValue(100);
  const before = getLogBuffer().length;
  beginDashboardStartup(null);
  clock.mockReturnValue(130);
  recordStartup("init requested");
  expect(getLogBuffer()).toHaveLength(before);
  clock.mockReturnValue(10130);
  enableStartupLogging(enabled);
  recordStartup("init received");
  const messages = getLogBuffer().slice(before).map(entry => entry.args[0]);
  expect(messages).toEqual(enabled ? ["[dashboard-startup] +0ms client started", "[dashboard-startup] +30ms init requested",
    "[dashboard-startup] +10030ms init received"] : []);
});
