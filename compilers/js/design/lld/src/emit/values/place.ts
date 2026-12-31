import { design } from "../../../design.js";
import type { ConstantId } from "@core/storage/constant";
import type { TypeId } from "@types/rows/type-rows";
import { Location } from "@program/targets/control/events";
import type { Field } from "@core/storage/layout";
import { type mut, type uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import { type ExpressionId, object } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Address, Stored } from "../frame/address.js";

/** [lld] Observe the value and its optional key once, in order, before a later effect can change either. Used for delayed installations and expression operands. */
export function held(frame: mut<Frame>, value: Stored): Stored {
    design();
}

/** [lld] Spell the already selected local, element or field as a load or assignment target. */
export function content(tree: mut<Tree>, address: Address): ExpressionId {
    design();
}

/** [lld] Spell the saved key or the supplied static field name at a location boundary. */
export function passedKey(tree: mut<Tree>, address: Address): ExpressionId {
    design();
}

/** [lld] Resolve the field through layout/model/place.fieldAt. */
export function fieldRow(source: Source, type: TypeId, position: uint32): Field {
    design();
}

/** [lld] Select the field and its optional companion key from one evaluated receiver. Keep this address for an installation or consume the pair at a selected Deref. */
export function fieldAddress(
    frame: mut<Frame>,
    source: Source,
    type: TypeId,
    position: uint32,
    object: ExpressionId,
): Address {
    design();
}

/** [lld] Decide whether this field's calling convention stores an address key. */
export function fieldKeyed(source: Source, type: TypeId, position: uint32): boolean {
    design();
}

/** [lld] Choose a collision-free key member beside the field. */
export function keyField(source: Source, type: TypeId, position: uint32): string {
    design();
}

/** [lld] Spell each supplied path component using the chosen layout and saved keys. Never repeat a bound check. */
export function placeAddress(frame: mut<Frame>, source: Source, place: Location): Address {
    design();
}

/** [lld] Read an already selected constant or saved place for both range cleanup and bounds. */
export function coordinate(frame: mut<Frame>, source: Source, input: Location | ConstantId): ExpressionId {
    design();
}

/** [lld] Begin a staged native record or plain constructor receiver with an own data slot for any field whose ordinary assignment would invoke an inherited setter. */
export function emptyObject(frame: mut<Frame>, source: Source, type: TypeId): ExpressionId {
    design();
}

/** [lld] The fields of one object literal. Each field with a loan key writes that key beside its value. */
export class ObjectFields {
    constructor(type: TypeId) {
        design();
    }

    /** [lld] Take the fields in the order of the layout. */
    append(this: mut<ObjectFields>, frame: mut<Frame>, source: Source, position: uint32, value: Stored): void {
        design();
    }

    build(frame: mut<Frame>): ExpressionId {
        design();
    }
}
