/** [lld]
 * Owns: Which inputs of a routine bring along the origins of its object or its result.
 * Excludes: The names of these origins, which origins.ts writes.
 */
import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { BindingRef } from "@core/bodies/structure";
import type { InstanceKey } from "@core/storage/key";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Link } from "../frame/link.js";

/** [lld] Whether an input of the constructor gives the object its origins, so that a call infers them. */
export function infersOrigins(link: Link, id: Id<InstanceKey>): boolean {
    design();
}

/** [lld] An interface value comes by its bits, so that a loan of it has the origin that the value carries: source.origin_r. */
export function interfaceLoan(link: Link, type: TypeId, mode: PassingMode): boolean {
    design();
}

/** [lld] Whether the constructor input is a record whose loans go into the object. Its type names the origins of the object. */
export function carriedInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    design();
}
