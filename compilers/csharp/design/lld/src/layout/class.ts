import { design } from "../design.js";
import { type Kind } from "@types/domains/domains";
import type { Field } from "@core/storage/layout";
import type { Run, ProgramPool } from "@core/storage/run";
import type { Program } from "@program/rows/program";
import { type TypeId } from "@types/rows/type-rows";

export function fieldRun(program: Program, type: TypeId): Run<Field, ProgramPool> {
    design();
}

export function fieldAt(program: Program, type: TypeId, position: uint32): Field {
    design();
}

export function platformOwner(program: Program, type: TypeId): boolean {
    design();
}

export function clrHandle(program: Program, id: TypeId): boolean {
    design();
}

export function nativeHandle(program: Program, type: TypeId): boolean {
    design();
}

export function storedSlot(program: Program, type: TypeId, index: uint32): boolean {
    design();
}

export function storedHandle(program: Program, type: TypeId): boolean {
    design();
}

export function inlineCount(program: Program, type: TypeId): uint32 | null {
    design();
}

export function opaqueValue(program: Program, type: TypeId): boolean {
    design();
}

export function ownStruct(program: Program, type: TypeId): boolean {
    design();
}

export function identity(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] Width in bytes of a known CLR scalar. Numeric native layouts use the same widths. */
export function scalarName(kind: Kind): string | null {
    design();
}

export function scalarWidth(kind: Kind): uint32 {
    design();
}

export function applied(program: Program, type: TypeId): boolean {
    design();
}
