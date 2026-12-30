// Verify installed dashboards manage credentials in the host while retaining local development settings.
import { jest } from "@jest/globals";
import DashboardSettingsPopup from "dashboard-settings-popup";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

let container;
let root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// ----------------------------------------------------------------------------------------------
// @desc Select through the visible dropdown to exercise both the model and the key-bucket state.
// @param {string} provider - Dashboard option value.
function selectProvider(provider) {
  const select = container.querySelector("#llm-provider-select");
  act(() => {
    select.value = provider;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

test("installed dashboards use the host prompt, sharing the Anthropic key and keeping Jev separate", async () => {
  const app = { configureProviderKey: jest.fn().mockResolvedValue(true) };
  const configParams = { configuredKeyProviders: [ "anthropic" ], "LLM Provider": "anthropic" };
  const onKeySaved = jest.fn();
  const onSave = jest.fn();
  act(() => root.render(createElement(DashboardSettingsPopup, { app, configParams, onKeySaved, onSave })));
  const keyButton = () => container.querySelector(".dashboard-settings-api-key-input-row button");
  expect(container.querySelector(".dashboard-settings-api-key-input")).toBeNull();
  selectProvider("anthropic-sonnet");
  expect(keyButton().textContent).toBe("Replace saved key");
  await act(async () => keyButton().click());
  expect(app.configureProviderKey).toHaveBeenCalledWith("anthropic");
  expect(onKeySaved).toHaveBeenCalledWith("anthropic");
  selectProvider("jev");
  expect(keyButton().textContent).toBe("Add API key");
  await act(async () => keyButton().click());
  expect(app.configureProviderKey).toHaveBeenCalledWith("jev");
  expect(onKeySaved).toHaveBeenCalledWith("jev");
  act(() => container.querySelector(".config-popup-btn--submit").click());
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ apiKey: "", llmProvider: "anthropic-sonnet" }));
  selectProvider("none");
  expect(keyButton()).toBeNull();
});

test("cancel and failed saves leave availability unchanged and allow another attempt", async () => {
  const app = { configureProviderKey: jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce({ embedCallFailed: true }) };
  const configParams = { configuredKeyProviders: [], "LLM Provider": "openai" };
  const onKeySaved = jest.fn();
  act(() => root.render(createElement(DashboardSettingsPopup, { app, configParams, onKeySaved })));
  const button = container.querySelector(".dashboard-settings-api-key-input-row button");
  await act(async () => button.click());
  expect(container.textContent).not.toContain("Unable to save");
  await act(async () => button.click());
  expect(button.disabled).toBe(false);
  expect(container.textContent).toContain("Unable to save");
  expect(onKeySaved).not.toHaveBeenCalled();
});

test("the development preview retains local key editing", () => {
  const configParams = { "LLM Provider": "openai", "OpenAI API Key": "fixture" };
  act(() => root.render(createElement(DashboardSettingsPopup, { app: {}, configParams })));
  const input = container.querySelector(".dashboard-settings-api-key-input");
  expect(input.type).toBe("password");
  expect(input.value).toBe("fixture");
});
