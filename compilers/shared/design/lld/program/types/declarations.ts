/** [lld]
 * Publish the written identifiers of the selected external declaration in signature order via Bindings.inputNode, skipping quoted parameters. Keep a missing identifier as null. The receiver is separate from these parameters.
 * Owns: Callable definitions, signatures and body annotations
 * Preserve the callable header signature before substitution alongside the opaque positions of each demanded operation.
 * Excludes: Computing a type again
 */

import { design } from "../../design.js";
import { type InstanceId, type InstanceKey } from "../../core/storage/key.js";
import type { Body } from "../../core/bodies/body.js";
import { type BodyForm } from "../../core/bodies/function.js";
import { Origin } from "../../core/storage/origin.js";
import { CallSignature, Definition } from "../../core/storage/signature.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type owned } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import type { Arrows } from "../../lowering/expressions/closures.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import { PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Selected } from "../../typing/rows/targets.js";
import type { ProgramRows } from "../rows/program.js";

export function formOf(modifier: FunctionModifier | null): BodyForm {
    design();
}

export function settled(body: Body, early: boolean): void {
    design();
}

export function definition(bindings: Bindings, id: DeclarationId): Definition {
    design();
}

export function publish(
    bindings: Bindings,
    headers: Headers,
    target: Selected,
    code: owned<Verified>,
    rows: mut<ProgramRows>,
): void {
    design();
}

/** [lld] A generated predicate helper keeps its diagnostic origin. Use the
 * declaring alias for its module and name when the original marker has one.
 */
export function copyDefinition(bindings: Bindings, headers: Headers, key: InstanceKey, origin: Origin): Definition {
    design();
}

export function publishCopy(
    source: Definition,
    headers: Headers,
    header: CallableHeader,
    code: owned<Verified>,
    rows: mut<ProgramRows>,
): void {
    design();
}

export function publishClosure(headers: Headers, arrows: Arrows, code: owned<Verified>, rows: mut<ProgramRows>): void {
    design();
}

export function declaredSignature(
    headers: Headers,
    type: TypeId,
    owner: TypeId | null,
    access: PassingMode | null,
    rows: mut<ProgramRows>,
): CallSignature {
    design();
}

export function publishClassForms(bindings: Bindings, headers: Headers, rows: mut<ProgramRows>): void {
    design();
}

/** [lld]
 * Record opaque transport from the original formal positions before closing them.
 * An unconstrained parameter grants no way to make its value or access its parts.
 * The same holds inside a native handle with only such arguments and no visible
 * fields, and for an optional form of either. Classify the receiver and constructor
 * result from the declared owner. A base constraint still permits only
 * observation. Construction of a fieldless handle with opaque arguments
 * creates the container without delivering an element. Keep concrete,
 * otherwise constrained and unknown positions visible. For a delivered
 * parameter require a source in the original inputs or receiver.
 * A native make<T>(): T supplies a value. Passing a T
 * through an identity function or taking it from a handle of T can transport it.
 * Do not infer opacity from equality of the substituted types.
 */
export function publishExternal(
    bindings: Bindings,
    headers: Headers,
    target: Selected,
    deviceBody: InstanceId | null,
    rows: mut<ProgramRows>,
): void {
    design();
}
