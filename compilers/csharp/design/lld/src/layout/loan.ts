import type { Binding, SelectedBody } from "@program/targets/control/bodies";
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

/** [lld] Use the same selected formal for its declaration, direct call and CLR export. A stored, captured or suspended loan requires a stable address. An escaping loan returned by native reference can use in or ref, while an owned result carrying the loan needs a descriptor. A lazy iterator or a suspending task transports every by-reference input to its activation. Keep an existing view, read sum or callable representation. Scalars travel by value only without address or escape. */
export function storedInput(body: SelectedBody, input: Binding, type: Type): boolean {
    design();
}
