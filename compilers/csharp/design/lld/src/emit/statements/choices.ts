import type { Type } from "../../tree/type.js";
import type { Choose, Arm } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Require published constant labels and equivalent native equality on every arm. */
export function labels(type: Type, node: Choose<Use>): boolean {
    design();
}

/** [lld] Evaluate a test at its original point. Carry its value across any handoff work before the decision. Even an unreachable arm does not erase handoff. Only one direct Outcomes with an Impossible edge fixes the native condition. Retain a literal boolean directly without a separate discard. Keep context-dependent tests and their effects. A handoff identical to the decision is the test itself. The surrounding statement owns the normal join. */
export function writeTest(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}

/** [lld] Evaluate the keys in nested misses, stopping at the first match and completing reached decisions in reverse order. For a joint test assign its result to the supplied bool. A final exhaustive group has no joint decision and uses no bool. Evaluate its final required test for effect and enter the shared child once. */
function writeKeys(frame: mut<Frame>, source: Source, arm: Arm<Use>, index: uint32, result: uint32 | null): void {
    design();
}

/** [lld] Emit the key and guard tests before the arm body. Keep reached test completions in joins and return the next search label. Only a final exhaustive key group can omit its joint decision. */
export function testArm(
    frame: mut<Frame>,
    source: Source,
    arm: Arm<Use>,
    last: boolean,
    joins: mut<uint32[]>,
): uint32 | null {
    design();
}

/** [lld] Append an ordered choice arm without redundant braces if no declaration requires a scope. Return whether control falls through. */
export function appendArm(frame: mut<Frame>, body: uint32): boolean {
    design();
}
