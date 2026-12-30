/** [lld]
 * Owns: Typed closure fields, invocation object and release convention.
 * Excludes: Matching function origins or reading a capture through a proof slot.
 */

import { design } from "../../../design.js";
import type { Input } from "@core/storage/signature";
import { type Frame, heldAs, holding } from "../frame/frame.js";
import type { mut, uint32 } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { Statement } from "../../tree/statement.js";
import { Parameter, Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { contentType, origin } from "./typing.js";

/** [lld] Spell the native object field used for a captured environment. */
export const objectName = "object";

/** [lld] Name an otherwise unnamed environment field at its stable capture position. */
export function captureName(position: uint32): string {
    design();
}

/** [lld] Read one capture from the ordered signature. Read Selection.environment(id) in source order. Input.type and Input.content supply the closed field even for a device-only closure. A device supplier layout stays on the device input. */
export function captureSlot(link: Link, id: ClosureId, position: uint32): Input {
    design();
}

/** [lld] Use the signature capture count, including zero. Use the same selected environment to reserve the name, lay out fields, construct them and release them. Do not request a host body to read its shape. */
export function captureCount(link: Link, id: ClosureId): uint32 {
    design();
}

/** [lld] Read the requested origin mode from layout.environments.convention(id). */
export function lends(link: Link, id: ClosureId, change: boolean): boolean {
    design();
}

/** [lld] Name the typed environment, including constrained origin parameters for stored loans. */
export function environmentType(link: mut<Link>, id: ClosureId): Id<Type> {
    design();
}

/** [lld] Read the native release obligation from layout.environments.convention(id). */
export function endsPlanned(link: Link, id: ClosureId): boolean {
    design();
}

/** [lld] Read executor use for release from layout.environments.convention(id). */
export function endsLooped(link: Link, id: ClosureId): boolean {
    design();
}

/** [lld] Read failure of release from layout.environments.convention(id). */
export function endsThrowing(link: Link, id: ClosureId): boolean {
    design();
}

/** [lld] Consume the typed environment once and call its one selected end with the supplied executor if required. Preserve its declared failure convention. */
export function endObject(link: mut<Link>, id: ClosureId, object: ExpressionId, loop: ExpressionId | null): Statement {
    design();
}

/** [lld] Read signature.captures and their selected bindings in order. Share mutable cells, retain owner fields and emit the indicated consuming release. */
export function writeEnvironment(link: mut<Link>, id: ClosureId): void {
    design();
}

/** [lld] Use the selected native capture layout for the environment address. */
export function environmentPointer(link: mut<Link>, id: ClosureId): Id<Type> {
    design();
}

/** [lld] Add one environment pointer input and reference it in the closure body. */
export function capturedInput(link: mut<Link>, id: ClosureId, extra: mut<IdList<Parameter>>): ExpressionId {
    design();
}

/** [lld] Build the struct with the captures in their order. A capture that a call takes stands in a filled Keep. */
export function makeEnvironment(frame: mut<Frame>, id: ClosureId, values: IdList<Expression>): ExpressionId {
    design();
}

/** [lld] Use heldAs and holding to construct exactly the contentType declared for each capture. A borrowed scalar or whole view carries its native value. An address-bearing loan carries the origin-qualified pointer. Wrap an owned capture in Keep only when Environments.kept selects this exact field. Release only a remaining occupant, and use the ordinary field end for all other owners. The stepped release uses the same per-field decision. A materialized host callable with captures owns its typed record through newobject. Never lend a stack record to the returned callable. Bind each loan to the original place supplied by the creator and its supports, even when the loan survives the creator. No allocation for an empty record or a direct function. Move only the prepared captures into the chosen environment and preserve supports through the entire callable lifetime. */
export function settleCaptures(frame: mut<Frame>, id: ClosureId, values: IdList<Expression>): ExpressionId {
    design();
}

/** [lld] The end of the captures of an arrow that is only called. Null where Mojo ends them by itself. */
export function endEnvironment(
    link: mut<Link>,
    id: ClosureId,
    value: ExpressionId,
    loop: ExpressionId | null,
): Statement | null {
    design();
}

/** [lld] The name of the environment as an input of the function and as a field of its frame. */
export const capturedName = "captured";
