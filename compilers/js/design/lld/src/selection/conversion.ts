import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { type Shape, type Shapes } from "../layout/model/shape.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";

class ConversionForm implements ImplicitlyCopyable {
    readonly label: string;
    readonly parts: uint32;
    readonly open: boolean;
    readonly element: string | null;

    constructor(label: string, parts: uint32, open: boolean, element: string | null) {
        this.label = label;
        this.parts = parts;
        this.open = open;
        this.element = element;
    }

    same(other: ConversionForm): boolean {
        design();
    }
}

export type { ConversionForm };

export const convertSame = new ConversionForm("same", 0, false, null);
export const convertText = new ConversionForm("text", 0, false, null);
export const convertError = new ConversionForm("error", 0, false, null);
export const convertBytes = new ConversionForm("bytes", 0, false, null);
export const convertUnknown = new ConversionForm("unknown", 0, false, null);
export const convertData = new ConversionForm("data", 0, false, null);
export const convertNull = new ConversionForm("null", 1, false, null);
export const convertUndefined = new ConversionForm("undefined", 1, false, null);
export const convertList = new ConversionForm("list", 1, false, null);
export const convertSpread = new ConversionForm("spread", 1, false, null);
export const convertTask = new ConversionForm("task", 1, false, null);
export const convertPromise = new ConversionForm("promise", 1, false, null);
export const convertFunction = new ConversionForm("function", 1, true, null);
export const convertRest = new ConversionForm("rest", 2, true, null);
export const convertUnion = new ConversionForm("union", 1, true, null);
export const convertView = new ConversionForm("view", 0, false, null);
export const convertRecord = new ConversionForm("record", 0, false, null);
export const convertSlice = new ConversionForm("slice", 1, false, null);
export const convertSequence = new ConversionForm("sequence", 1, false, null);
export const convertAsyncSequence = new ConversionForm("async sequence", 1, false, null);

export function unknown(what: string, text: string): Error {
    design();
}

export class Conversion implements ImplicitlyCopyable {
    readonly kind: ConversionForm;
    readonly parts: uint32;

    constructor(kind: ConversionForm, parts: uint32) {
        design();
    }

    complete(): boolean {
        design();
    }
}

export function conversionOf(text: string, parts: uint32): Conversion {
    design();
}

export class Conversions {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): Conversion {
        design();
    }

    after(position: uint32): uint32 {
        design();
    }

    add(this: mut<Conversions>, conversion: Conversion): void {
        design();
    }

    open(this: mut<Conversions>, kind: ConversionForm, parts: uint32): uint32 {
        design();
    }

    close(this: mut<Conversions>, position: uint32): void {
        design();
    }

    partOf(union: uint32, shape: Shape): uint32 | null {
        design();
    }

    measure(this: mut<Conversions>, first: uint32, last: uint32, values: uint32): boolean {
        design();
    }
}

export function present(program: Program, type: TypeId): TypeId {
    design();
}

export class ConversionCheck {
    data: IdList<TypeRow>;

    constructor(types: uint32) {
        design();
    }

    add(this: mut<ConversionCheck>, type: TypeId, at: uint32): void {
        design();
    }

    object(this: mut<ConversionCheck>, type: TypeId): void {
        design();
    }

    elements(this: mut<ConversionCheck>, shape: Shape, at: uint32): boolean {
        design();
    }

    fits(this: mut<ConversionCheck>, program: Program, shapes: Shapes, rows: Conversions): boolean {
        design();
    }
}
