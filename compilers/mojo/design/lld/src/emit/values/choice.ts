/** [lld] Resolve a borrowed arm at the declaration, including during isa and projection on self. Call the named test and read methods from the use. Derive position in the representative and project through shared arm correspondence. */
/** [lld] Use the declaration order for the alternatives of the native Variant. Project each arm into the use by the common correspondence. Use the payload type of the generic declaration for self access and for the target of a borrowed pointer. */
/** [lld] The read type of a text arm is StringSpan at its own origin. The selector uses the same type. A projection keeps the span form. */
/** [lld] Inspect the tag in the source union, then build the chosen arm using the destination union's own representation. */
/** [lld] Use one Variant for a read, containing one alternative per source arm. Pointer alternatives retain their own origins. Scalar collisions use the same wrapper as the owner. A test and its projection must use exactly the same native type. */
/** [lld] An owned Optional promoted to a wider choice must be consumed on both paths. In the absent branch explicitly end the empty Optional before returning the absence arm. Only the present branch extracts its payload. */
import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { uint32 } from "@platform/core";
import { Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function nativeChoice(link: Link, type: TypeId): boolean {
    design();
}

export function recordChoice(link: Link, type: TypeId): boolean {
    design();
}

export function choiceArm(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    design();
}

export function choiceType(link: mut<Link>, type: TypeId, view: boolean): Id<Type> {
    design();
}

export function makeChoice(link: mut<Link>, type: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    design();
}

export function testChoice(
    link: mut<Link>,
    union: TypeId,
    value: ExpressionId,
    arm: TypeId,
    view: boolean,
): ExpressionId {
    design();
}

export function readChoice(
    link: mut<Link>,
    union: TypeId,
    value: ExpressionId,
    arm: TypeId,
    view: boolean,
): ExpressionId {
    design();
}

/** [lld] Call the one function of this pair of unions that moves each alternative of the source into the target. The source and the target can also be an Optional: its value and None are then the two alternatives. An alternative that the target does not have was excluded by a test before and is left out. */
export function presentChoice(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Take one arm out of an owned union: `self.payload^.unwrap[String]()`. A plain arm is read. A wrapped arm gives its content. */
export function takeChoice(link: mut<Link>, union: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Whether the union has this alternative. */
export function hasArm(link: Link, union: TypeId, arm: TypeId): boolean {
    design();
}

/** [lld] The same with a given constructor, for a view whose type names the origin of its loan. */
export function readWith(
    link: mut<Link>,
    union: TypeId,
    shell: ExpressionId,
    arm: TypeId,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Supply one typed payload to the specified read constructor. Resolve contextual scalar literals and absence first. */
export function makeRead(
    link: mut<Link>,
    union: TypeId,
    form: Id<Type>,
    arm: TypeId,
    value: ExpressionId,
): ExpressionId {
    design();
}

export function viewPosition(link: Link, union: TypeId, arm: TypeId): uint32 | null {
    design();
}

export function viewArm(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    design();
}
