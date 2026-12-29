import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cast, Coalesce, TypeTest } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";
import type { Use } from "@program/targets/control/events";

/** [lld] Use the closed tag, null test or proven discriminant without boxing. */
export function test(frame: mut<Frame>, source: Source, node: TypeTest<Use>, value: uint32): uint32 {
    design();
}

/** [lld] Construct only the chosen arm and preserve the selected backing and payload. Use the actual source and destination layouts, including a conversion that follows a narrowing. Do not substitute the destination for the source. */
export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32, target: TypeId): uint32 {
    design();
}

/** [lld] Deliver an already checked alternative into its destination representation, including byte absence, tagged storage and exact identity. For equal tagged types at a value delivery, materialize the selected union from a borrowed descriptor. A loan destination uses unionRead directly. */
export function deliverValue(frame: mut<Frame>, source: Source, from: TypeId, to: TypeId, value: uint32): uint32 {
    design();
}

/** [lld] Read the selected nonempty payload once and keep the fallback conditional. Run node.acquire once on the present path after observing the left and before delivery. The present alternatives already agree with the result. Keep the same representation or project the non-null arm or subset. Only explicit Cast nodes change the alternatives. With expression-only alternatives emit ?: directly. Only alternatives with statement prefixes need a result home and separate assignments. If the fallback type is never, evaluate it only in the absent arm, finishNever there and continue with the present value. A void call never supplies a C# operand. Keep UnionLoan for a choice of read descriptors of the same tagged type. Materialize an owned union only at a value read. Preserve the native left type when saving for the presence test. Finish installs.yes after acquiring the present payload, installs.no after preparing a returning fallback. Retain the result by reference for a writable place. Complete the decision at normal rejoin. When returning an owned union convert a present UnionLoan through the matching concrete Read, just as for the fallback. Do not bind a loan directly to a concrete result. When the result remains a union and both operands are read loans, keep both descriptor arms as UnionLoan. Read the selected payload only at its eventual use. A callable in a borrowed union cannot be copied into a new owned union. When the use discards the result and the fallback never returns, keep the test and the two required completions. A void result has no payload field to extract from the present arm. */
export function coalesce(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    design();
}

/** [lld] Deliver the selected arm to a typed read descriptor, preserving a supplied backing or forwarding a descriptor. A saved union is a whole physical union even when the actual started as a single arm. Read its tag from storage. Use a static arm tag only with a payload location. Use an existing address for identity. Snapshot an unaddressed read value, including an unchanged foreach element, since the CLR forbids taking a writable reference to that iteration variable. */
export function unionRead(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Print the supplied source or narrowed set of tags directly for one transition between two tagged representations. Write cases for fields present in both CLR layouts. A narrowed source never gains a field for an alternative first introduced in the destination. */
function deliverArms(frame: mut<Frame>, source: Source, selected: TypeId, target: TypeId, value: uint32): uint32 {
    design();
}

/** [lld] Select the live left payload or the lazily evaluated fallback as one CLR location. Keep the fallback prefix and the present acquisition in opposite branches before selecting the ref. Apply the same terminal fallback rule before taking the managed reference to the surviving arm. Finish installs.yes after acquiring the present payload, installs.no after preparing a returning fallback. Retain the result by reference for a writable place. Complete the decision at normal rejoin. */
function coalescePlace(frame: mut<Frame>, source: Source, node: Coalesce<Use>, result: TypeId): uint32 {
    design();
}

/** [lld] Evaluate the source use once before passing its value to unionRead. Use at a borrowed union destination without a prepared operand. */
export function writeUnionLoan(frame: mut<Frame>, source: Source, use: Use): uint32 {
    design();
}
