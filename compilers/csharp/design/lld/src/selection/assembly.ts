import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { type TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { Adapter } from "../tree/binding.js";
import { type Supplier } from "./names.js";

export class Mismatch implements ImplicitlyCopyable {
    readonly matched: uint32;
    readonly reason: string;
    constructor(matched: uint32, reason: string) {
        design();
    }
}

export function productMatch(link: Supplier, adapter: Adapter): Mismatch | null {
    design();
}

/** [lld] Close CLR T positions over the selected physical storage types, including the result after a byref marker. Test exact receiver, mode, owner, arity, parameters and result. A record in a stored argument is still a storage position. */
export function storageMatches(
    program: Program,
    layout: mut<Layout>,
    row: External,
    owner: TypeId,
    link: Supplier,
): boolean {
    design();
}

/** [lld] A changing struct receiver requires the checked ref parameter and uses its original typed location on every exit. The receiver is the target of the invocation. The ref argument prefix belongs only on ordinary parameters. An object receiver is a class handle passed by in. */
export function assemblyAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | Mismatch | null {
    design();
}
