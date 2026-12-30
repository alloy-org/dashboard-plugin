// Check the actual habit label markup independently of cache and history calculations.
import { jest } from "@jest/globals";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

const habit = {
  avgMoodOnDone: 2, avgMoodOnOff: 1, daysDone: 4, delta: 1, doneWithMood: 4,
  label: '**Exercise** <img onerror="">', offWithMood: 3, weekStreak: 1,
};
await jest.unstable_mockModule("energy-per-habit-service", () => ({
  loadEnergyPerHabit: async () => ({ habits: [ habit ], windowDays: 7 }),
}));
const { default: EnergyPerHabitWidget } = await import("energy-per-habit");

it("keeps Markdown but removes handlers in habit labels", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    await act(async () => root.render(createElement(EnergyPerHabitWidget, { app: {} })));
    const label = container.querySelector(".habit-row-label");
    expect(label.querySelector("strong").textContent).toBe("Exercise");
    expect(label.querySelector("[onerror]")).toBeNull();
  } finally {
    await act(async () => root.unmount());
  }
});
