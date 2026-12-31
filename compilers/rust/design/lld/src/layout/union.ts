/** [lld]
 * Owns: Rust payload and arm forms for selected optionals.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeNames } from "@program/types/public-names";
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

export function unionName(program: Program, type: TypeId): string {
    design();
}
export function unionPath(program: Program, type: TypeId): string {
    design();
}

export function partName(program: Program, names: TypeNames, type: TypeId): string {
    design();
}

export function loanName(program: Program, type: TypeId): string {
    design();
}
export function loanPath(program: Program, type: TypeId): string {
    design();
}
