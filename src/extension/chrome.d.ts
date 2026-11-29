/**
 * Minimal typings for the chrome.* APIs the popup uses. Kept local instead of
 * depending on @types/chrome; extend if the popup starts using more APIs.
 */
declare namespace chrome {
  namespace runtime {
    function getManifest(): { version: string };
    const lastError: { message?: string } | undefined;
  }
  namespace tabs {
    interface Tab {
      id?: number;
      url?: string;
      title?: string;
    }
    function query(q: { active?: boolean; currentWindow?: boolean }): Promise<Tab[]>;
    function get(tabId: number): Promise<Tab>;
    function create(p: { url: string }): Promise<Tab>;
  }
  namespace scripting {
    interface InjectionResult<T> {
      frameId: number;
      result?: T;
    }
    function executeScript<T>(p: {
      target: { tabId: number; allFrames?: boolean };
      files?: string[];
      func?: (...args: never[]) => T | Promise<T>;
      world?: "ISOLATED" | "MAIN";
    }): Promise<InjectionResult<Awaited<T>>[]>;
  }
}
