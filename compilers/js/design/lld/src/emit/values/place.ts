import type { ConstantId } from "@core/storage/constant";
/** [lld] Native representations of selected addresses and values. This unit never traverses a projection expression. */
import { design } from "../../../design.js";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import type { Field } from "@core/storage/layout";
import type { TypeId } from "@types/rows/type-rows";
import type { Location } from "@program/targets/control/events";
import type { Tree } from "../../tree/tree.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] The evaluated backing and its selected key, or a direct assignable local. */
export class Address implements ImplicitlyCopyable {
    /** [lld] Stable base expression in the emitted tree. */
    readonly base: ExpressionId;
    /** [lld] Evaluated key, absent on a direct local. */
    readonly key: ExpressionId | null;
    /** [lld] Native member spelling when a fixed field permits property syntax. */
    readonly known: string | null;
    /** [lld] Companion lvalue for an address-valued field, consumed when crossing the explicit dereference. */
    readonly companion: ExpressionId | null;
    /** [lld] Keep the base and key together until the final use or installation. */
    constructor(base: ExpressionId, key: ExpressionId | null, known: string | null, companion: ExpressionId | null) {
        design();
    }
}

/** [lld] A direct native value or an evaluated location passed as two words. */
export class Stored implements ImplicitlyCopyable {
    /** [lld] Read value, transferred owner or location base. */
    readonly value: ExpressionId;
    /** [lld] Location key when required by the ABI, otherwise absent. */
    readonly key: ExpressionId | null;
    /** [lld] The fixed field that supplies this value, available until the operand chooses its access. */
    readonly field: Address | null;
    /** [lld] A dynamic key denotes a pair. A fixed address denotes the corresponding member expression. Null denotes an ordinary value. */
    constructor(value: ExpressionId, location: ExpressionId | Address | null) {
        design();
    }
}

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
