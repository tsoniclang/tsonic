/** [lld]
 * Owns: Match closed values, signatures, origins and closure captures to their rows before publication
 * Use core/bodies/inputs.resultOf for producer slots as verification does. Match each closed result to the
 * occurrence that produced it. Check binding reads, intrinsic results, constructors, calls, conversions,
 * arm installations and suspension results in the existing occurrence walk. Preserve proven narrowing.
 * Require a single canonical class, record, interface and cleanup row for each indexed type.
 * Check the converting operation at a cast. Moving its operand at that same point is not the cast result.
 * Require a checked view of the same root for a narrowed read. Its type must match the Test or Borrow
 * view or the result slot of its Copy or Move. Check membership in the stored union independently.
 * A short circuit with no arm installations can be a statement of type void. Its value form is boolean,
 * including a predicate whose installations disappeared during specialization. Never accept void with a value installation.
 * The type of a prefix agrees with its result unless the result chain terminates at a non-returning expression.
 * Follow only result edges, check each intermediate row independently, and reject a cycle.
 * When a narrowed invocation produces a different type, the next operation must
 * widen exactly its temporary at the next phase of that same invocation. Match
 * the selected signature to the temporary and the expression to the widened result.
 * Reject a missing, unrelated or mistyped conversion.
 * Excludes: Choosing a callable or inferring a type
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureBuild } from "../../core/operations/build.js";
import { type Constant, type ConstantId } from "../../core/storage/constant.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { CallSignature } from "../../core/storage/signature.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";

export function validSignature(program: Program, signature: CallSignature): boolean {
    design();
}

export function matchesCallable(program: Program, type: TypeId, signature: CallSignature): boolean {
    design();
}

/** [lld]
 * Check each statement and expression origin and each closed type, constant,
 * callable and delivery against the owning program after structural coverage.
 * Match a fixed pattern position to the unsigned constant of its bound
 * and the remaining capacity of an appended range to its reserve operand.
 * Require each literal decision to test its own coalescence for
 * the presence of the active arm. Share one index of storage producers
 * across those decisions in the verified body. Construct it only for
 * bodies with literal decisions. For an immediate answer check the boolean type
 * and value. For a materialized input follow the decision to the enclosing
 * coalescence's test and the exact write of that literal in its own child.
 * The selected arms, after any recorded negation, must give the same answer.
 * A void Coalesce has no present acquisition or installation on
 * either arm. Its test still needs the same presence check. For a
 * value compare the closed present alternatives with those delivered
 * at the join, excluding absence. A Widen bound directly
 * to the implicit arm may project or restore absence, but may not
 * change that payload. A different payload requires an explicit arm.
 * Check a Widen at an arm Cast against its own source and result.
 * A projected field has its storage type unless a conversion
 * at that exact projection widens the field to the published type.
 * An in-range local point cannot justify a reference to a different program row.
 */
export function validOccurrences(program: Program, code: Verified): boolean {
    design();
}

export function validClosure(program: Program, owner: InstanceId, body: Body, op: ClosureBuild): boolean {
    design();
}

export function validConstant(program: Program, value: Constant, id: ConstantId): boolean {
    design();
}

export function validDeclarations(program: Program): boolean {
    design();
}
