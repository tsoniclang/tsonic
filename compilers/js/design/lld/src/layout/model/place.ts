import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Body } from "@core/bodies/body";
import { type Place, type Step, type Taken } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import type { Field } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import { Id } from "@base/identity/id";
import { type uint32 } from "@platform/core";
import { type Shapes } from "./shape.js";

export function stepAt(rows: Body, place: Place, position: uint32): Step {
    design();
}

export function slotRoot(place: Place): Id<Slot> {
    design();
}

export function rootType(program: Program, rows: Body, place: Place): TypeId {
    design();
}

export function typeAfter(rows: Body, place: Place, count: uint32, root: TypeId): TypeId {
    design();
}

export function storageDepth(rows: Body, shapes: Shapes, place: Place, root: TypeId): uint32 {
    design();
}

export function throughSlice(rows: Body, shapes: Shapes, place: Place, root: TypeId): boolean {
    design();
}

export function takenType(program: Program, rows: Body, value: Taken): TypeId {
    design();
}

export function fieldAt(program: Program, shapes: Shapes, type: TypeId, position: uint32): Id<Field> {
    design();
}
