/** [lld]
 * Print a complete where predicate for each subject with its locally quantified loan names.
 * Separate consecutive methods by a line without indentation.
 * Only a signature owns its where clause. Adapters following the body must not repeat the constraints.
 * Write a where clause for every constrained receiver. Combine bounds on the same receiver with +. Include constraints on owner parameters in the method clause.
 * Group implementations with explicit arguments only when their concrete application, retained owner parameters, bounds and lifetimes agree.
 * Use one lifetime and type parameter list for a generic implementation. An implementation for a closed application retains its owner lifetime arguments.
 * Owns: Methods by owner and lifetime signature, functions and their free adapters.
 * Print generic parameters after lifetime parameters. Group implementation blocks by their full binder.
 * Group each parameter list and measure it with the result type at its use site.
 * Group closed implementations by application. Print the selected receiver arguments on its impl and leave the method binders local to each function.
 * Excludes: Selecting functions or changing their ownership and boundaries.
 */
import { design } from "../../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Routine } from "../../tree/routine.js";
import type { Writer } from "../writer.js";

/** [lld] In one module, link methods in item order by exact owner and lifetime binders. Acknowledged routines keep their private boundary. Output each group at its first member. Place generators and fixed symbol adapters outside the impl. */
export class Routines {
    constructor(tree: Tree) {
        design();
    }
    member(index: uint32): boolean {
        design();
    }
    write(out: mut<Writer>, tree: Tree, index: uint32, row: Routine): void {
        design();
    }
}
