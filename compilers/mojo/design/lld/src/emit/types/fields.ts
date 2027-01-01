import type { IdList } from "@base/identity/list";
import type { uint32 } from "@platform/core";
import type { Method, StructField } from "../../tree/item.js";
import type { SignatureInput } from "../../tree/type.js";
/** [lld] The companion owns tests and projections that name a borrowed arm by its Self origin. Use the same allocated stem as the owning field.
 * A union with overlapping mutable positions accepts only its selected arm and Which[tag]. Its initializer sets all absent fields. A view uses the origin of each actual field and the mutable positions in the same header order.
 */
/** [lld] Give both owner and read structs the same native parameters. Refer to each projected payload under its binder in fields, Variant alternatives, transfer signatures and the return type of the conversion. Supply those parameters before origins in a companion application. */
/** [lld] Copy a projected value with the same native operation as other reads, including a span whose bytes must become owned. */
/** [lld] Keep one origin for every text span as for every pointer. Lend the bytes of the text arm directly. Reconstruct a String only when copying the read view to an owner. */
/** [lld] A read struct has a single Variant payload. Name the exact origin of each borrowed place in declaration order. The owner lends the active arm once. The read copies only a selected copyable alternative and preserves the owning representation. */
/** [lld] Use the same owner projection as a direct read when constructing the typed loan of a boxed arm. */
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Binding } from "../../tree/binding.js";
import type { Link } from "../frame/link.js";

/** [lld] The read companion takes the first arm origin, any mutable origin of the contained value, then the other independent arm origins. In lent use the enclosing mutable parameter with each interior field origin. The outer pointer borrows each arm immutably, including an arm that itself contains a mutable loan. */
export function writeFieldChoice(link: mut<Link>, type: TypeId, binding: Id<Binding>, name: string): void {
    design();
}

/** [lld] Initialize an exclusive payload. The first field takes the discriminant and only the active slot takes a value. A union and a read interface use the same typed tag. Transfer an owned payload and copy a read pointer. */
export function activeConstructor(
    link: mut<Link>,
    fields: IdList<StructField>,
    number: uint32,
    active: string | null,
    content: SignatureInput,
): Method {
    design();
}
