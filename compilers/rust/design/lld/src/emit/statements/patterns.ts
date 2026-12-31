/** [lld]
 * Owns: Rust pattern bindings for the true arm of an optional test.
 * Excludes: Re-evaluating a producer or deciding whether an optional read is legal.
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
