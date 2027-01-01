/** [lld]
 * Owns: Applied arguments, predicates, independent operation witnesses and binders on explicit ends.
 * Omit fixed parameters from binders. Preserve their types on the receiver. Use the same declaration slots as the method.
 * Keep the release bound selected by the hook. The witness appears on the trait and never in the stored type.
 * Excludes: Selecting ends, storage, the cleanup body and its ordering.
 */
import { design } from "../../../design.js";
import type { OutputStructs } from "../../selection/structs.js";
import type { TypeEnd } from "../../tree/item.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import type { Type } from "../../tree/type.js";
import type { Forms } from "./typing.js";

/** [lld] Retain fixed arguments as typed Rust values in the implementation target. Leave the target absent for a fully general declaration. */
export function releaseArguments(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    design();
}

/** [lld] Require the exact consuming operation of an owned field with open arguments. Within the same ownership component keep direct parameter bounds to avoid a circular proof. */
export class EndApplications {
    /** [lld] Project foreign operation demand on the stored arguments of each retained layout, including nested applications. */
    constructor(forms: Forms, structs: OutputStructs) {
        design();
    }

    /** [lld] Bind the arguments of the selected end. Carry each independent witness on the trait and propagate it to its open field predicate or hook. */
    apply(tree: mut<Tree>, forms: Forms, owner: TypeId, end: mut<TypeEnd>): void {
        design();
    }
}

/** [lld] Bind the parameters used by the explicit end, including each independent operation witness. */
export function releaseParameters(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    design();
}
