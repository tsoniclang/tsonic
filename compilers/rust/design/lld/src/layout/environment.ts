/** [lld]
 * Owns: Rust environment declarations, lifetimes and adapter names.
 * Excludes: Propagating retained suppliers or transfers through the call graph.
 */

import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Binding, CallbackSupplier, Signature } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { TypeId } from "@types/rows/type-rows";
import type { ClosureId } from "@core/storage/key";
import type { PairIndex } from "@base/identity/pair-index";

/** [lld] Generate a private type name for the closed capture record. */
export function environmentName(id: ClosureId): string {
    design();
}

/** [lld] Choose a plain Rust item when the selected callable representation permits it. */
export function functionStorage(selected: Selection, type: TypeId): boolean {
    design();
}

/** [lld] Intern native variants and views by selected type and supplier identity. */
export class Environments {
    /** [lld] Rust enum variants by selected alternative. */
    variants: PairIndex;
    /** [lld] Native borrowed views of the selected environments. */
    views: PairIndex;
    constructor(selected: Selection) {
        design();
    }
    /** [lld] Tie a parameter only to an exposed capture loan. */
    lifetime(signature: Signature, capture: Binding): boolean {
        design();
    }
    /** [lld] Choose the wrapper for the supplied call and end obligations. */
    adapter(supplier: CallbackSupplier, input: uint32): uint32 {
        design();
    }
}
