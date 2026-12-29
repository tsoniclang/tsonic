import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { QuotationId } from "../../types/formation/quotations.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { ClosureId, DeliveryId } from "../storage/key.js";
import type { Origin } from "../storage/origin.js";
import type { PlaceId, Taken } from "../storage/place.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { SlotId } from "../storage/slot.js";

// An object under construction. Its fields are written one by one as places.
export class Begin implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;

    constructor(result: SlotId, type: TypeId) {
        this.result = result;
        this.type = type;
    }
}

// Permit whole-object use. Release already covers the object as soon as all fields are written.
export class Complete implements ImplicitlyCopyable {
    readonly object: SlotId;

    constructor(object: SlotId) {
        this.object = object;
    }
}

export class ArrayBuild implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;
    readonly elements: Run<Taken, BodyPool>;

    constructor(result: SlotId, type: TypeId, elements: Run<Taken, BodyPool>) {
        this.result = result;
        this.type = type;
        this.elements = elements;
    }
}

// Every element has the zero value of its type.
export class ArrayFill implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;

    constructor(result: SlotId, type: TypeId) {
        this.result = result;
        this.type = type;
    }
}

// The value came from the source by a `Move`, a `Copy` or a `Borrow`.
export class Capture implements ImplicitlyCopyable {
    readonly value: SlotId;
    readonly source: PlaceId;
    // A use of the value in the arrow.
    readonly use: Origin;

    constructor(value: SlotId, source: PlaceId, use: Origin) {
        this.value = value;
        this.source = source;
        this.use = use;
    }
}

export class ClosureBuild implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly body: ClosureId;
    readonly captures: Run<Capture, BodyPool>;
    // Invocation of this arrow before it flows into a joined function value.
    readonly exclusive: boolean;

    constructor(result: SlotId, body: ClosureId, captures: Run<Capture, BodyPool>, exclusive: boolean) {
        this.result = result;
        this.body = body;
        this.captures = captures;
        this.exclusive = exclusive;
    }
}

export class InterfaceBuild implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly delivery: DeliveryId;
    readonly value: SlotId;
    readonly access: PassingMode;

    constructor(result: SlotId, delivery: DeliveryId, value: SlotId, access: PassingMode) {
        this.result = result;
        this.delivery = delivery;
        this.value = value;
        this.access = access;
    }
}

// Puts a value, or a union with fewer arms, into a union.
export class Widen implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly from: TypeId;
    readonly to: TypeId;
    readonly value: Taken;

    constructor(result: SlotId, from: TypeId, to: TypeId, value: Taken) {
        this.result = result;
        this.from = from;
        this.to = to;
        this.value = value;
    }
}

// One text. A part is a text, a number or a truth value.
export class Join implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly parts: Run<Taken, BodyPool>;

    constructor(result: SlotId, parts: Run<Taken, BodyPool>) {
        this.result = result;
        this.parts = parts;
    }
}

// The `FunctionAst` of an `ast` parameter. In a template the number is the position among the `ast` parameters of the function,
// and in an instance a row of the quotations of the program. No body that a backend gets has this operation.
export class Quoted implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly type: TypeId;
    readonly quotation: QuotationId;

    constructor(result: SlotId, type: TypeId, quotation: QuotationId) {
        this.result = result;
        this.type = type;
        this.quotation = quotation;
    }
}

export type Build = Begin | Complete | ArrayBuild | ArrayFill | ClosureBuild | InterfaceBuild | Widen | Join | Quoted;
