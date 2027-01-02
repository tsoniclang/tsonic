/** [lld]
 * Owns: Typed closure fields, invocation object and release convention.
 * Resolve the environment of a boxed closure in the calling or consuming method from the enclosing callable's read origin. Only its construction sees individual captures.
 * Excludes: Matching function origins or reading a capture through a proof slot.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureId } from "@core/storage/key";
import type { Input } from "@core/storage/signature";
import type { mut, uint32 } from "@platform/core";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { Statement } from "../../tree/statement.js";
import { Parameter, Type } from "../../tree/type.js";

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

/** [lld] The object behind the box of this callable, with the callable's own read origin. */
export function boxedEnvironment(link: mut<Link>, id: ClosureId): Id<Type> {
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

/** [lld] A suspended body keeps the address of its environment in the frame. */
export function keepsAddress(link: Link, id: ClosureId): boolean {
    design();
}

/** [lld] Add the environment as a changeable input with inferred origins, def compare(mut captured: Captures[_]). A frame takes its address instead. Return the place of the environment. */
export function capturedInput(link: mut<Link>, id: ClosureId, extra: mut<IdList<Parameter>>): ExpressionId {
    design();
}

/** [lld] The environment place, or its address for a frame. */
export function capturedArgument(link: mut<Link>, id: ClosureId, environment: ExpressionId): ExpressionId {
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
