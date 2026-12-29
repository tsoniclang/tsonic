import type { Binding } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { design } from "../../design.js";
import type { ResultBinding } from "@types/rows/origins";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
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

/** [lld] Choose in or ref from the exact use and binding storage, preserving identity. */
export function lend(use: Use, binding: Binding): boolean {
    design();
}
