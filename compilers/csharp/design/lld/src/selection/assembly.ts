import type { ImplicitlyCopyable } from "@platform/core";
import { design } from "../../design.js";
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

export function storageMatches(
    program: Program,
    layout: mut<Layout>,
    row: External,
    owner: TypeId,
    link: Supplier,
): boolean {
    design();
}

export function assemblyAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | Mismatch | null {
    design();
}
