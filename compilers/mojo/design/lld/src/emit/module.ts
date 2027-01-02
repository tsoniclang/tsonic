/** [lld] Bind a typed step in generic routines after their type arguments and before the origins. */
/** [lld] Declare the reached static traits once in the common module, using its own bindings. */
/** [lld] The declaration owns the accessor, the initializer and the publication key of a kept constant. */
/** [lld] A free method of a generic owner binds the owner parameters as local variables. */
/** [lld] Emit a host function once at its representative. A generic struct and its constructors form one declaration. Each generic declaration has its own parameter scope. */
/** [lld]
 * Owns: Produce module trees and collect the declarations requested by those trees.
 * Start the group of each selected type, routine or constant at its origin. Keep synthetic helpers after the authored groups.
 * Attach source lines to the definition of each selected function, constant and constant maker.
 * Excludes: Running the body writer as a discovery pass.
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Layout } from "../layout/layout.js";
import type { OutputNames } from "../selection/names.js";
import type { Refusal } from "@program/targets/refusal";
import { Tree } from "../tree/tree.js";
import { Link } from "./frame/link.js";

export class Descriptors {
    readonly test: boolean;

    constructor(test: boolean, count: uint32) {
        design();
    }

    /** [lld] Fold the requests made during actual writing into the type module before rendering. */
    collect(this: mut<Descriptors>, link: Link): void {
        design();
    }

    uses(position: uint32): boolean {
        design();
    }
}

export function emitModule(
    program: Program,
    layout: Layout,
    names: OutputNames,
    file: uint32,
    descriptors: mut<Descriptors>,
): Tree | Refusal {
    design();
}

export function emitTypes(
    program: Program,
    layout: Layout,
    names: OutputNames,
    descriptors: Descriptors,
    visible: Uint32Vector,
): Tree {
    design();
}
