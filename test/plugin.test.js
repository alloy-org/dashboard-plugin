/**
 * [Claude-authored file]
 * Created: 2026-02-20 | Model: claude-sonnet-4-5-20250929
 * Task: Plugin integration tests — renderEmbed, onEmbedCall, appOption
 * Prompt summary: "jest tests for the Amplenote dashboard plugin API surface"
 */
import { jest } from "@jest/globals";
import plugin from 'plugin';

// Mock Amplenote app object
const mockApp = {
  context: {
    // ------------------------------------------------------------------------------------------
    // @desc Provide the host theme CSS expected by renderEmbed.
    // @returns {Promise<string>} Mock theme stylesheet.
    async getStyleProperties() { return ":root { --color-background-primary: #fff; }"; },
    lightDarkMode: "light",
  },
  settings: {
    'LLM API Key': 'test-key',
    'LLM Provider': 'openai'
  },

  async getTaskDomains() {
    return [
      { name: 'Work', handle: 'work' },
      { name: 'Personal', handle: 'personal' }
    ];
  },

  async getTaskDomainTasks(domain) {
    return [
      {
        uuid: 'task-1',
        content: 'Test task 1',
        completedAt: null,
        dismissedAt: null,
        startAt: Date.now(),
        victoryValue: 5,
        important: true,
        urgent: false
      }
    ];
  },

  async getMoodRatings(start, end) {
    return [
      { timestamp: Date.now(), rating: 4 }
    ];
  },

  async filterNotes(query) {
    return [];
  },

  async getNoteContent({ uuid }) {
    return '# Test Note\n\nContent here';
  },

  async createNote(name, tags) {
    return 'test-uuid';
  },

  async insertNoteContent({ uuid }, content) {
    return true;
  },

  async navigate(url) {
    return true;
  },

  async openSidebarEmbed(width) {
    return true;
  },

  async openEmbed() {
    return true;
  },

  async prompt(title, options) {
    return null;
  },

  async setSetting(key, value) {
    this.settings[key] = value;
    return true;
  }
};

// [Claude] Generated tests for: Amplenote dashboard plugin (renderEmbed, onEmbedCall, appOption)
// Date: 2026-02-20 | Model: claude-sonnet-4-5-20250929
describe('Dashboard Plugin', () => {
  describe('renderEmbed', () => {
    it('should return HTML string', async () => {
      const html = await plugin.renderEmbed(mockApp);

      expect(html).toBeDefined();
      expect(typeof html).toBe('string');
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html');
      expect(html).toContain('</html>');
    });

    it('should inline the client bundle rather than encoding it as a data URI', async () => {
      const html = await plugin.renderEmbed(mockApp);

      expect(html).toContain('<script type="text/javascript">');
      expect(html).not.toContain('data:text/javascript;base64,');
    });

    it('should include dashboard root element', async () => {
      const html = await plugin.renderEmbed(mockApp);

      expect(html).toContain('dashboard-root');
    });

    it('should not include the legacy callPlugin global', async () => {
      const html = await plugin.renderEmbed(mockApp);

      expect(html).not.toContain('callPlugin');
    });

    it('should handle errors gracefully', async () => {
      const errorPlugin = { ...plugin };
      const originalRender = errorPlugin.renderEmbed;

      // This shouldn't throw
      const html = await originalRender.call(errorPlugin, mockApp);
      expect(html).toBeDefined();
    });
  });

  describe('onEmbedCall', () => {
    it('should handle init action', async () => {
      const result = await plugin.onEmbedCall(mockApp, 'init');

      expect(result).toBeDefined();
      expect(result.settings.dashboard_elements.length).toBeGreaterThan(0);
      expect(result.tasks).toBeUndefined();
    });

    // The host's callLLM and callDecisionModel replies keep their data in fields and expose it through getters, which
    // the embed bridge drops; onEmbedCall must hand the embed the documented properties as plain fields.
    it('copies callLLM and callDecisionModel getter properties into plain objects', async () => {
      class HostLlmResponse {
        constructor() { this._textOutput = '{"ok":true}'; this._json = { id: 'msg_1' }; }
        get textOutput() { return this._textOutput; }
        get callCost() { return 0.01; }
      }
      class HostDecisionResponse {
        constructor() { this._json = { answers: { task_1: { score: 2.4, type: 'score' } } }; }
        get answers() { return this._json.answers; }
      }
      const bridgeApp = { ...mockApp, callDecisionModel: jest.fn(async () => new HostDecisionResponse()),
        callLLM: jest.fn(async options => (options.checkQuota ? 4.5 : new HostLlmResponse())) };

      const llmResult = await plugin.onEmbedCall(bridgeApp, 'callLLM', { input: [], model: 'claude-haiku-5-5', timeoutMs: 1000 });
      const decisionResult = await plugin.onEmbedCall(bridgeApp, 'callDecisionModel', { questions: {} });
      const quotaResult = await plugin.onEmbedCall(bridgeApp, 'callLLM', { checkQuota: true });

      expect(JSON.parse(JSON.stringify(llmResult))).toEqual({ callCost: 0.01, textOutput: '{"ok":true}' });
      expect(JSON.parse(JSON.stringify(decisionResult))).toEqual({ answers: { task_1: { score: 2.4, type: 'score' } } });
      expect(quotaResult).toBe(4.5);
    });

    it('should handle getTaskDomainTasks action', async () => {
      const result = await plugin.onEmbedCall(mockApp, 'getTaskDomainTasks', 'work');

      expect(result).toBeDefined();
      expect(Array.isArray(result)).toBe(true);
    });

    it('should handle getMoodRatings action', async () => {
      const start = Date.now() - 86400000;
      const end = Date.now();
      const result = await plugin.onEmbedCall(mockApp, 'getMoodRatings', start, end);

      expect(result).toBeDefined();
      expect(Array.isArray(result)).toBe(true);
    });

    // [Claude] Task: test standard API pass-through for navigate and setSetting
    // Prompt: "widgets call standard API methods directly; plugin.js bridges them to the real app"
    // Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
    it('should pass through navigate to app.navigate', async () => {
      const spyApp = {
        ...mockApp,
        navigate: jest.fn().mockResolvedValue(true),
      };
      const result = await plugin.onEmbedCall(spyApp, 'navigate', 'https://www.amplenote.com/notes/abc');
      expect(spyApp.navigate).toHaveBeenCalledWith('https://www.amplenote.com/notes/abc');
      expect(result).toBe(true);
    });

    it('saves dashboard preferences and declines unrelated settings', async () => {
      const spyApp = {
        ...mockApp,
        setSetting: jest.fn().mockResolvedValue(true),
      };
      await plugin.onEmbedCall(spyApp, "setSetting", "LLM Provider", "openai");
      expect(spyApp.setSetting).toHaveBeenCalledWith("LLM Provider", "openai");
      for (const setting of [ "myKey", "OpenAI API Key", "Jev Access Token", "dashboard_api_key_health" ]) {
        expect(await plugin.onEmbedCall(spyApp, "setSetting", setting, "ignored")).toBeNull();
      }
      expect(spyApp.setSetting).toHaveBeenCalledTimes(1);
    });

    it('should pass through createNote to app.createNote', async () => {
      const spyApp = {
        ...mockApp,
        createNote: jest.fn().mockResolvedValue('new-uuid'),
      };
      const result = await plugin.onEmbedCall(spyApp, 'createNote', 'Test Note', ['tag1']);
      expect(spyApp.createNote).toHaveBeenCalledWith('Test Note', ['tag1']);
      expect(result).toBe('new-uuid');
    });

    it('should return a note through boundedNoteContent only when it fits the length', async () => {
      const spyApp = { ...mockApp, getNoteContent: jest.fn().mockResolvedValue('0123456789') };
      await expect(plugin.onEmbedCall(spyApp, 'boundedNoteContent', { uuid: 'short' }, 10)).resolves.toBe('0123456789');
      await expect(plugin.onEmbedCall(spyApp, 'boundedNoteContent', { uuid: 'long' }, 9)).resolves.toEqual({ omittedCharacters: 10 });
      expect(spyApp.getNoteContent).toHaveBeenCalledWith({ uuid: 'long' });
    });

    it('should return error for unknown action', async () => {
      const result = await plugin.onEmbedCall(mockApp, 'unknownAction');

      expect(result).toBeNull();
    });

    // ----------------------------------------------------------------------------------------------
    // @desc Loading the layout cannot wait for even one slow host method, including a missing-layout write.
    it("returns configuration without issuing any data reads or writes", async () => {
      const blocked = jest.fn(() => new Promise(() => {}));
      const app = { context: { refreshSettings: blocked }, filterNotes: blocked, getMoodRatings: blocked, getTaskDomains: blocked,
        getTaskDomainTasks: blocked, setSetting: blocked, settings: {} };
      const result = await plugin.onEmbedCall(app, "init");
      expect(result).toMatchObject({ needsDomainRefresh: true, needsLayoutRepair: true, taskDomains: [] });
      expect(blocked).not.toHaveBeenCalled();
    });

    // ----------------------------------------------------------------------------------------------
    // @desc Only synchronized planning preferences cross the bridge in a background refresh.
    it("returns refreshed planning preferences separately from init", async () => {
      const latest = { dashboard_project_match_scores: "scores", dashboard_quarterly_plan_toggles: "toggles", private: "secret" };
      const app = { context: { refreshSettings: async () => latest }, settings: {} };
      expect(await plugin.onEmbedCall(app, "refreshDashboardSettings")).toEqual({
        dashboard_project_match_scores: "scores", dashboard_quarterly_plan_toggles: "toggles" });
    });

    it('should resolve an error envelope when init throws past soft-fail guards', async () => {
      const brokenApp = {
        ...mockApp,
        get settings() { throw new Error('settings boom'); },
      };

      const result = await plugin.onEmbedCall(brokenApp, 'init');

      expect(result).toMatchObject({ embedCallFailed: true, error: 'settings boom', errorAction: 'init' });
      expect(typeof result.errorStack).toBe('string');
      expect(result.tasks).toBeUndefined();
    });

    // The embed's app Proxy watches for this envelope to report per-method bridge failures, so pass-through actions
    // must carry the same marker and action name that init does.
    it('should resolve an error envelope naming the action when a pass-through call throws', async () => {
      const brokenApp = { ...mockApp, navigate: async () => { throw new Error('navigate boom'); } };

      const result = await plugin.onEmbedCall(brokenApp, 'navigate', 'https://www.amplenote.com/notes/abc');

      expect(result).toMatchObject({ embedCallFailed: true, error: 'navigate boom', errorAction: 'navigate' });
    });
  });

  describe('appOption', () => {
    it('should have Open Dashboard option', () => {
      expect(plugin.appOption).toBeDefined();
      expect(plugin.appOption['Open Dashboard']).toBeDefined();
      expect(typeof plugin.appOption['Open Dashboard']).toBe('function');
    });

    it('should have Open Dashboard (Full) option', () => {
      expect(plugin.appOption).toBeDefined();
      expect(plugin.appOption['Open Dashboard (Full)']).toBeDefined();
      expect(typeof plugin.appOption['Open Dashboard (Full)']).toBe('function');
    });
  });
});
