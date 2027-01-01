/** [lld]
 * Owns: Which inputs of a routine bring along the origins of its object or its result.
 * Excludes: The names of these origins, which origins.ts writes.
 */
import type { mut } from "@platform/core";
import type { SignatureInput, Type } from "../../tree/type.js";
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import type { Binding as SelectedBinding, SelectedBody } from "@program/targets/control/bodies";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

/** [lld] Whether an input of the constructor gives the object its origins, so that a call infers them. */
export function infersOrigins(link: Link, id: Id<InstanceKey>): boolean {
    design();
}

/** [lld] Whether the constructor input is a record whose loans go into the object. Its type names the origins of the object. */
export function carriedInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    design();
}
/** [lld] Whether the constructor takes the origin for reading of its object from this record, which it stores for change. Only the first such record does, and only if no other input gives a loan for reading. */
export function leadsReads(link: Link, body: SelectedBody, id: BindingRef): boolean {
    design();
}
/** [lld] Whether a constructor stores the loan of this input for change. Null without a stored loan. The origin of a stored loan is a parameter of the class. */
export function storedAccess(link: Link, body: SelectedBody, id: BindingRef): boolean | null {
    design();
}
/** [lld] The type of a value that goes into the object of a constructor, with the origins of the object. */
export function storedContent(link: mut<Link>, source: TypeId | null, type: TypeId, content: PassingMode): Id<Type> {
    design();
}
/** [lld] The form of an input whose loans go into the object of a constructor: source: Reader[Self.origin_r]. An origin that the object does not have stays open. */
export function storedInput(link: mut<Link>, body: SelectedBody, input: SelectedBinding): SignatureInput {
    design();
}
/** [lld] Whether the object of the constructor has several loans for change, whose origins are erased. */
export function storesErased(link: Link, body: SelectedBody): boolean {
    design();
}
/** [lld] Whether the type of a constructor input names the origin for change of its object: facts: Facts[_, Self.origin_m]. */
export function namesChange(link: Link, body: SelectedBody, id: BindingRef): boolean {
    design();
}
/** [lld] Whether the constructor keeps the view of a union. The input has the origins of the object, because the view carries them and not a place: form: FormRead[Self.origin_r, Self.origin_m]. */
export function storedView(link: Link, body: SelectedBody, id: BindingRef): boolean {
    design();
}
/** [lld] The writer of an input and each of its callers ask here for the form of a text. Only an input that no result, pause, capture or interface keeps is a span. */
export function textInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    design();
}

/** [lld] Whether the input shows a value of a parameter of this function: key: ReadOf[K, o]. Use the full position from the routine subject to recognize an unretained requirement receiver and pass the witness directly. */
export function parameterInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    design();
}
