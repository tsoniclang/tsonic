import type { SelectedBody } from "@program/targets/control/bodies";
import type { Location } from "@program/targets/control/events";
import type { Definitions } from "@program/targets/definitions";
import { design } from "../../design.js";
import type { PackedField } from "@core/storage/packed";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Run, ProgramPool } from "@core/storage/run";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export function rawPointer(layout: ClassLayout | null): boolean {
    design();
}

/** [lld] Whether the class is imported. Its values are handles and are compared with `is`. */
export function nativeHandle(program: Program, id: TypeId): boolean {
    design();
}

/** [lld] Whether two values of this class are the same only as objects. */
export function identity(program: Program, id: TypeId): boolean {
    design();
}

export function fieldRun(program: Program, type: TypeId): Run<Field, ProgramPool> {
    design();
}

export function fieldAt(program: Program, type: TypeId, position: uint32): Field {
    design();
}

export function ownStruct(program: Program, type: TypeId): boolean {
    design();
}

export function fieldName(program: Program, type: TypeId, name: string): string {
    design();
}

export function needsUnits(field: PackedField, outer: uint32): boolean {
    design();
}

/** [lld] Whether one struct stands for all applications of this class. */
export function genericClass(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] The type of a field as its declaration or the open record writes it. */
export function openField(program: Program, source: Definitions, type: TypeId, position: uint32): TypeId | null {
    design();
}

/** [lld] Follow the declaration of the selected place. Use this same source type for the end's parameter requirements and for emission. */
export function declaredPlace(
    program: Program,
    source: Definitions,
    body: SelectedBody,
    value: Location,
): TypeId | null {
    design();
}
