/** [lld]
 * Owns: The last await of a task whose result and last release share one end.
 * Excludes: Every other await.
 */

import { design } from "../../../design.js";
import type { Sequence } from "@core/bodies/statements";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Share a terminal delivery end only when all published resume and close paths agree on it. */
export function terminalAwait(frame: mut<Frame>, page: Source, node: Sequence): boolean {
    design();
}
