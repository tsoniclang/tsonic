import type { Point } from "@core/bodies/structure";
import type { Use } from "@program/targets/control/events";
import type { ArmSource } from "../values/arm.js";
import type { TypeId } from "@types/rows/type-rows";
/** [lld]
 * Select an open joined arm with the same projection as the test. Only a move takes the payload from the owner.
 * When a projection uses a binding already established by the same condition, consume exactly the pending parent read that supplied its place. Retain independent uses of each payload.
 * Use the occurrence in the original test for a shadow candidate, including the matching term in a chain. Require the projection to be the next and last access.
 * Owns: Rust pattern bindings for the true arm of an optional test.
 * Use a narrowing only at its own selected decision and outcome, and only at an identical native place. Bind once, preserving the original loan form.
 * The loan in a successful pattern is a safe Rust reference. Dereference it for a value and reuse it directly for a read.
 * Replacing a whole compound guard with one pattern requires pure tests of one native subject. Reserve conjunctions of independent local presence tests in statements for the tuple pattern. An immediate selected move from an unshared local uses an owned pattern at branch entry or on the continuation of an adjacent guard. A read binds by reference.
 * Use the selected variant word for its binding and the ordinary naming policy for a collision.
 * Require one proof per outcome and distinct exhaustive tags with compatible loans or two immediate moves before recording a second pattern.
 * Preserve the evaluation order of a compound decision as a chain. Bind an equivalent stable leaf for a proven read on the outcome requiring all tests, including a pattern already used on the lazy path. Each operand retains its polarity and its original work.
 * Use shared suggestions for a checked payload and retain alternatives for later scope resolution.
 * Preserve the loaded loan form of a checked union arm. Differentiating this from a borrowed box determines the interface address.
 * Supply the selected type names when requesting arm names, including record aliases and intrinsic scalars.
 * Excludes: Re-evaluating a producer or deciding whether an optional read is legal.
 * Require a typed Presence with the same stable place and polarity. A Method conveys no presence proof.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 */
import { design } from "../../../design.js";
import type { Fault } from "@types/domains/operators";
import { BoundCheck, Proven, TestOnly } from "@program/targets/control/events";
import type { Frame, ExpressionId } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Binding } from "../../tree/binding.js";
import type { Run } from "../../tree/run.js";
import type { mut, uint32 } from "@platform/core";

/** [lld] Accept only tag tests of distinct immutable local options, joined by native lazy conjunction. A prepared operand does not qualify. Require every local use emitted since first to borrow an unboxed payload. Reject whole-option methods even on a home also used by a projection. Redirect these places through the pattern loan together or leave them all unchanged. */
export function presentHomes(frame: mut<Frame>, page: Source, test: ExpressionId, first: uint32): Run<Binding> | null {
    design();
}

/** [lld] A proven bound is unconditional. A test-only bound can be omitted only outside test output. */
export function boundProven(page: Source, check: Fault | BoundCheck | null): boolean {
    design();
}

/** [lld] Index a native branch by the identity of the shared decision. */
export function enterDecision(
    frame: mut<Frame>,
    point: Point | null,
    test: ExpressionId,
    statement: Source | null,
): void {
    design();
}
/** [lld] Resolve a coincident arm in the written union first. For an open tagged family use the same storage and arm image as the test before binding or extracting its payload. Read a proven, stable arm through the pattern binding. Otherwise use the selected general arm operation. */
export function projectedArm(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    owner: ArmSource,
    arm: TypeId,
): ExpressionId | null {
    design();
}
