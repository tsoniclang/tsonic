import { design } from "../../design.js";
import { type NumericDomain } from "@names/declarations/standard";
import { type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type RuntimeName } from "../runtime/catalog.js";
import { type Intrinsic, type NumberName } from "../tree/intrinsic.js";

export function nativeCount(program: Program, type: TypeId): uint32 | null {
    design();
}

export function numberKind(domain: NumericDomain): NumberName {
    design();
}

export function numberType(domain: NumericDomain): Intrinsic {
    design();
}

export function typeName(program: Program, type: TypeId): Intrinsic | RuntimeName | null {
    design();
}

export function plainType(program: Program, type: TypeId): boolean {
    design();
}
