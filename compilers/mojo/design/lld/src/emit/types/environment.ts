/** [lld]
 * Owns: Typed closure fields, invocation object and release convention.
 * Excludes: Matching function origins or reading a capture through a proof slot.
 */

import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { mut, uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Type } from "../../tree/type.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { ClosureId } from "@core/storage/key";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

/** [lld] Name an otherwise unnamed environment field at its stable capture position. */
export function captureName(position: uint32): string {
    design();
}

/** [lld] Name the typed environment, including constrained origin parameters for stored loans. */
export function environmentType(link: mut<Link>, id: ClosureId): Id<Type> {
    design();
}

/** [lld] Read signature.captures and their selected bindings in order. Share mutable cells, retain owner fields and emit the indicated consuming release. */
export function writeEnvironment(link: mut<Link>, body: SelectedBody): void {
    design();
}

/** [lld] Move only the prepared captures into the chosen environment and preserve supports through the entire callable lifetime. */
export function settleCaptures(frame: mut<Frame>, id: ClosureId, values: IdList<Expression>): ExpressionId {
    design();
}
