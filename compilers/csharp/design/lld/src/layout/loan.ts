import { design } from "../../design.js";
import type { ResultBinding } from "@types/rows/origins";
import type { Body } from "@core/bodies/body";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Reference } from "../tree/expression.js";
import { Type } from "../tree/type.js";

export function scalarInput(type: Type, origins: ResultBinding, receiver: boolean, input: uint32): boolean {
    design();
}

export function loan(program: Program, id: TypeId, read: boolean): boolean {
    design();
}

export function carried(program: Program, type: TypeId, read: boolean): boolean {
    design();
}

export function resultType(type: Type, read: boolean, ownedResult: boolean, native: boolean): Type {
    design();
}

export function lend(rows: Body, value: Reference): boolean {
    design();
}
