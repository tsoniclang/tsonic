/** [lld]
 * Owns: Rust optional forms and the chosen names of each enum, loan and case.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Definitions } from "@program/targets/definitions";
import type { Program } from "@program/rows/program";
import type { mut, uint32 } from "@platform/core";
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

/** [lld] Count type arguments by their selected family, including the single payload of an option. A non-application or a fixed enum without a selected family contributes no positions. */
export function arity(program: Program, source: Definitions, type: TypeId): uint32 {
    design();
}

/** [lld] Read the same parameter in the open or closed image, using shared union correspondence. */
export function argument(program: Program, source: Definitions, type: TypeId, image: TypeId, index: uint32): TypeId {
    design();
}
