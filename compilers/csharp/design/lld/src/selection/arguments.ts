import { design } from "../../design.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { PassingMode } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { Type } from "../tree/type.js";
import { Transport } from "../tree/binding.js";

export function transport(program: Program, id: TypeId): Type | null {
    design();
}

export function scalarLoan(program: Program, row: External): boolean {
    design();
}

export function errorInput(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    design();
}

export function displayScalar(name: string): string {
    design();
}

export function metadata(type: Type): string {
    design();
}

/** [lld] An immutable string slice supplies ReadOnlySpan<string> over the same range. A retaining array still receives a separate array. */
export function passage(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    design();
}

export function outcome(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    design();
}

export function mutableFields(program: Program, layout: mut<Layout>, id: TypeId): Transport | null {
    design();
}
