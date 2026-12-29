import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import { type Operand, type PlaceId, type Taken } from "@core/storage/place";
import type { SlotId } from "@core/storage/slot";
import type { Field } from "@core/storage/layout";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export class Address implements ImplicitlyCopyable {
    readonly base: ExpressionId;
    readonly key: ExpressionId | null;
    readonly known: string | null;

    constructor(base: ExpressionId, key: ExpressionId | null, known: string | null) {
        design();
    }
}

export function content(tree: mut<Tree>, address: Address): ExpressionId {
    design();
}

export function passedKey(tree: mut<Tree>, address: Address): ExpressionId {
    design();
}

export function fieldRow(source: Source, type: TypeId, position: uint32): Field {
    design();
}

export function fieldKeyed(source: Source, type: TypeId, position: uint32): boolean {
    design();
}

export function keyField(source: Source, type: TypeId, position: uint32): string {
    design();
}

export function slotValue(frame: mut<Frame>, source: Source, slot: SlotId): ExpressionId {
    design();
}

export function slotAddress(frame: mut<Frame>, source: Source, slot: SlotId): Address {
    design();
}

export function taken(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    design();
}

export function behind(frame: mut<Frame>, source: Source, value: Taken): ExpressionId {
    design();
}

export function operand(frame: mut<Frame>, source: Source, value: Operand): ExpressionId {
    design();
}

export class Stored implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly key: ExpressionId | null;

    constructor(value: ExpressionId, key: ExpressionId | null) {
        design();
    }
}

export function incoming(frame: mut<Frame>, source: Source, value: Taken, location: boolean): Stored {
    design();
}

export function storesAddress(source: Source, id: PlaceId): boolean {
    design();
}

export function held(frame: mut<Frame>, source: Source, id: PlaceId, result: SlotId): Stored {
    design();
}

export function stored(frame: mut<Frame>, source: Source, id: PlaceId): Stored {
    design();
}

export function keyedField(source: Source, id: PlaceId): boolean {
    design();
}

export function placeValue(frame: mut<Frame>, source: Source, id: PlaceId): ExpressionId {
    design();
}

export function placeAddress(frame: mut<Frame>, source: Source, id: PlaceId): Address {
    design();
}
