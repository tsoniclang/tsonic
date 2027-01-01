import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId, PassingMode } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { Transport } from "../tree/binding.js";
import type { ImplicitlyCopyable } from "@platform/core";

export class Name implements ImplicitlyCopyable {
    readonly signature: string;
    readonly spelling: string;
    constructor(signature: string, spelling: string) {
        design();
    }
}

export function constructed(owner: string, args: Name[]): Name | null {
    design();
}

export function close(signature: string, args: Name[], owners: Name[]): string {
    design();
}

export function clrName(program: Program, layout: Layout, type: TypeId): Name | null {
    design();
}

export function containing(program: Program, layout: Layout, owner: TypeId | null): Name[] | null {
    design();
}

/** [lld] Native nullable fields travel in their selected representation even for reads. */
export function clrField(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    design();
}
