import type {RunningTestServer, TestInstallation} from "../support/runtime-harness.js";
import {
  publishNew as publishWithServerDefault,
  type PublishNewInput,
  type PublishResponse,
} from "../support/publishing.js";

export * from "../support/publishing.js";

/** Browser scenarios that comment on artifacts publish them in Annotate unless they choose a mode. */
export function publishNew(
  server: RunningTestServer,
  installation: TestInstallation,
  input: PublishNewInput,
): Promise<{readonly body: PublishResponse; readonly response: Response}> {
  return publishWithServerDefault(server, installation, {reviewMode: "annotate", ...input});
}
