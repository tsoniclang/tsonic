/** [lld]
 * Owns: Rust transfers out of lexical constructs and through a saved finalizer.
 * Only a direct call that forwards a failure result can stand for a fallible return. An already adapted call returns a plain value.
 * Excludes: Replaying guard changes or pending work on arrival.
 */

import { design } from "../../../design.js";
import type { StatementRef } from "@core/bodies/structure";
import type { mut, uint32 } from "@platform/core";
import type { Signal } from "@program/targets/control/bodies";
import type { Event, Suspension } from "@program/targets/control/events";
import type { CleanupInput } from "../cleanup/input.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Emit the selected return publication and transfer. Keep native return in tail position when no work intervenes. For a borrowed string leave the coercion from an exact owner address to a slice inside the success wrapper. */
export function leave(frame: mut<Frame>, page: Source, id: StatementRef, value: ExpressionId | null): void {
    design();
}

/** [lld] Group the carries of this finalizer by selected binding type and pending mode. Assign local variants only for distinct alternatives. */
export function payloadCount(frame: mut<Frame>, page: Source, finalizer: StatementRef, first: uint32): uint32 {
    design();
}
