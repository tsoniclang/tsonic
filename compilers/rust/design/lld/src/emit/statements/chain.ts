/** [lld]
 * Owns: The failing calls without a value at the end of a block, joined before its last release.
 * Excludes: Every other call.
 */

import { design } from "../../../design.js";
import type { Sequence } from "@core/bodies/statements";
import type { mut, uint32 } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] A read or literal with no saved observation or changes may stay in the native invocation. */
export function inlineInput(frame: Frame, page: Source, use: Use): boolean {
    design();
}

/** [lld] Return the first child of a common terminal unit interval or the child count when no interval applies. */
export function chainStart(frame: Frame, page: Source, node: Sequence): uint32 {
    design();
}

/** [lld] Emit consecutive unit calls with a shared ordered end and forward the saved Result. */
export function writeChain(frame: mut<Frame>, page: Source, node: Sequence, first: uint32): void {
    design();
}
