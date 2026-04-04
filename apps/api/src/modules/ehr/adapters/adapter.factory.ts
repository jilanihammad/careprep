import type { IEHRAdapter } from "../interfaces/ehr-adapter.interface.js";
import { MockEHRAdapter } from "./mock.adapter.js";
import { EpicEHRAdapter } from "./epic.adapter.js";
import { getActiveAdapter } from "../config/ehr.config.js";

/**
 * Resolves the correct EHR adapter based on the EHR_ADAPTER env var.
 */
export function createEHRAdapter(): IEHRAdapter {
  const adapter = getActiveAdapter();

  switch (adapter) {
    case "mock":
      return new MockEHRAdapter();
    case "epic":
      return new EpicEHRAdapter();
    default:
      throw new Error(`Unknown EHR adapter: "${adapter}". Supported: mock, epic`);
  }
}
