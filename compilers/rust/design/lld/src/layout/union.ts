/** [lld]
 * Owns: Rust optional forms and the chosen names of each enum, loan and case.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    design();
}

export function tagged(program: Program, type: TypeId): boolean {
    design();
}

export function nullable(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] One entry per selected non-null union and its loan. A case belongs to that pair. */
export class UnionNames {
    constructor() {
        design();
    }

    define(this: mut<UnionNames>, root: TypeId, name: string, loan: string): void {
        design();
    }

    add(this: mut<UnionNames>, root: TypeId, arm: TypeId, name: string): void {
        design();
    }

    name(program: Program, union: TypeId, loan: boolean): string {
        design();
    }

    path(program: Program, union: TypeId, loan: boolean): string {
        design();
    }

    variant(program: Program, union: TypeId, arm: TypeId): string {
        design();
    }
}
