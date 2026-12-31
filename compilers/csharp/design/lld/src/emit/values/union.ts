import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { TypeTest, Cast } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import type { BindingRef } from "@core/bodies/structure";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] For an immediate discriminant or an unsaved borrowed union argument follow only the operand of a tagged-to-tagged arm conversion. The shared tag and address of its active field already identify the borrowed value. Stop at any other expression, preserving the original evaluation and any saved value. */
export function tagSource(frame: Frame, value: uint32): uint32 {
    design();
}

/** [lld] Use the closed tag, null test or proven discriminant without boxing. A conversion between tagged layouts preserves the discriminant. For an immediate test, read its operand once without constructing another payload. Keep all prior observations, saves and cleanups. */
export function test(frame: mut<Frame>, source: Source, node: TypeTest<Use>, value: uint32): uint32 {
    design();
}

/** [lld] Forward a borrowed union descriptor unchanged across a change of the visible union arms. Its tag identifies the arm across layouts, and testing it must work even for a payload that cannot be copied. For a value conversion construct only the chosen arm and preserve the selected backing and payload. Use the actual source and destination layouts, including a conversion that follows a narrowing. Do not substitute the destination for the source. */
export function widenValue(frame: mut<Frame>, source: Source, node: Cast<Use>, value: uint32, target: TypeId): uint32 {
    design();
}

/** [lld] Deliver an already checked alternative into its destination representation, including byte absence, tagged storage and exact identity. Types with one struct need no conversion. For them at a value delivery, materialize the selected union from a borrowed descriptor. A loan destination uses unionRead directly. */
export function deliverValue(frame: mut<Frame>, source: Source, from: TypeId, to: TypeId, value: uint32): uint32 {
    design();
}

/** [lld] Before projecting a union, select only a fixed, unsaved read loan of a place with no backing, capture, suspension or escape requirement. */
export function confinedUnion(source: Source, use: Use, local: BindingRef): boolean {
    design();
}

/** [lld] Bind a fixed, confined read of an addressable union directly to the verified local of identical layout. Accept a reference, field, checked element ref or indexed location projection with the original evaluated selector. Return false without changing storage when the local requires a descriptor. */
export function bindUnionLocal(frame: mut<Frame>, source: Source, value: uint32, local: BindingRef): boolean {
    design();
}

/** [lld] Deliver the selected arm to a typed read descriptor, preserving a supplied backing or forwarding a descriptor. A saved union is a whole physical union even when the actual started as a single arm. Read its tag from storage. Use a static arm tag only with a payload location. Use an existing address for identity. For an unaddressed read of a sum pass the evaluated value to UnionLoan.Snapshot. For a single payload use Loan.Snapshot with its static tag. This includes an unchanged foreach element where the CLR forbids a writable reference. */
/** [lld] An absent source or a constructed zero arm has no payload address, including when a read save widened the source. Emit the absent descriptor without making the saved reference a cell. */
export function unionRead(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    design();
}

/** [lld] Print the supplied source or narrowed set of tags directly for one transition between two tagged representations. Write cases for fields present in both CLR layouts. A narrowed source never gains a field for an alternative first introduced in the destination. */
function deliverArms(frame: mut<Frame>, source: Source, selected: TypeId, target: TypeId, value: uint32): uint32 {
    design();
}
