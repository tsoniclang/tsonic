/** [lld] Use a local family trait per arity for applications of a native nominal
 * Resolve a field's constructor parameter against its declaring owner. Keep all arguments in the field's declaration scope, independent of release specialization.
 * constructor parameter. Its associated type Of binds the remaining arguments.
 * The constructor witness carries its fixed arguments in template order.
 * Define Of by the class declaration with each bound entry replaced by its
 * corresponding parameter, and each other position by a capture. Reuse this
 * implementation in every application of the same nominal head and holes.
 * A constructor used solely for identity needs only its type marker.
 */
import { design } from "../../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { Application, TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { Forms } from "./typing.js";

export function constructorType(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    open: TypeId | null,
    id: TypeId,
): Type {
    design();
}

export function familyBound(forms: Forms, actual: TypeId, prior: string | null): string | null {
    design();
}

export function projection(
    tree: mut<Tree>,
    forms: Forms,
    scope: InstanceId | TypeId | null,
    application: Application,
    id: TypeId,
): Type | null {
    design();
}

export function familyTraits(tree: mut<Tree>, forms: Forms): void {
    design();
}
