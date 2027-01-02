import type { ImplicitlyCopyable } from "@platform/core";
/** [lld] A saved loan of a record supplies the change slots of its active arm through its pointer type. Preserve those slots when shortening the read origin. */
/** [lld] A bare absent argument supplies a typed empty optional with no reference. A present one retains the injected origin. */
/** [lld] Name the source of an arm conversion once. Project common origins in target declaration order for all branches. A scalar or absent injection carries no loan. */
/** [lld] Supply text bytes at the selected read origin before a constructor widens the arm. Do not request the address of a String from its span. */
/** [lld] Keep the union identity at every membership test, including a numeric test of a typed owner. Ask the family for its tag. */
/** [lld] Resolve an abstract pointer field of self to its declared read pointer before the enclosing optional or union constructor. Use the original pointer and its selected lifetime, with no cast or copy of the payload. */
/** [lld]
 * Owns: Native tags and selected conversions.
 * An injected loan names the active alternative's change positions. Only positions absent in this alternative have the empty origin.
 * Use the read origin carried by the concrete pointee for the type inside an optional pointer. The pointer keeps its own origin. The absent alternative has no pointee or address.
 * Excludes: Inferring membership by testing source names.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { TypeTest } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

/** [lld] Compare the actual closed arm against the supplied identities. Equal cardinality does not prove membership. For a singleton evaluate the input for effects and give the constant membership result. A nullable sum checks presence against the requested alternatives. A tagged sum uses the native tag. For a Read of a binding narrowed by a preceding test, inspect the actual binding's representation. Test a borrowed Variant with the selector of its declared loan, and an owned Variant with the selector of its stored value. */
export function test(
    reading: Reading,
    frame: mut<Frame>,
    node: TypeTest<Use>,
    value: ExpressionId,
    borrowed: boolean,
): ExpressionId {
    design();
}

/** [lld] The selected destination and its spelling in the calling declaration. An input with a fixed type has no open spelling. */
export class InputType implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly declared: TypeId | null;

    constructor(type: TypeId, declared: TypeId | null) {
        design();
    }
}

/** [lld] Repackage a selected alternative with the originating loan or transferred ownership. A read conversion of a placed arm lends directly from that place. Never initialize an owned temporary with a loan. */
export function widen(
    frame: mut<Frame>,
    from: TypeId,
    input: InputType,
    owned: boolean,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] At a typed boundary read the actual expression type and the selected formal or element type. Construct a tagged union using the declaration of the destination, including a branch that contributes a constant arm. For different function types or different interface types use convertView once on the delivered descriptor. When they differ and the destination is a sum, use the same native repacking as an explicit widening. Apply the selected destination mode. Lend an address-bearing arm from the evaluated place directly. A subscript or dereference remains a place even though Mojo cannot track a destructive move there. No stack copy may become a loan backing. When widening a fresh arm to a read pointer, give an addressless expression one local before lending it. A projection rooted at a returned value can be addressless too. Keep a stored projection or an existing loan in place. The same rule applies at a cast, declaration, call and return. No overload or arm selection by names. Bind a computed view once with its declared origins before testing the alternatives. Select only a common arm with isa and its typed subscript. Narrow to one optional by testing for its present arm and constructing either that loan or an empty optional. Resolve an arm origin before implicit construction of the Variant. */
export function typedInput(
    frame: mut<Frame>,
    source: TypeId,
    input: InputType,
    owned: boolean,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Whether a union with `null` has a value. An Optional is compared with None and a choice tests its absent alternative. `read` tells the read of an owned union from its owner. */
export function presentTest(link: mut<Link>, type: TypeId, value: ExpressionId, read: boolean): ExpressionId {
    design();
}

/** [lld] Bind the original read once if needed. Visit only alternatives of the supplied intermediate type common to source and target. When there is no narrowing the intermediate is the source. */
export function convertRead(
    frame: mut<Frame>,
    source: TypeId,
    through: TypeId,
    target: TypeId,
    value: ExpressionId,
): ExpressionId {
    design();
}
