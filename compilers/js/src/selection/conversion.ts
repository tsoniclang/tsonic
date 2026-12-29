import { optionalPayload } from "@program/types/type-contents";
import { IdList } from "@base/identity/list";
import { libraryAsyncSequence, libraryError, librarySequence, libraryTask } from "@names/declarations/standard";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import {
    ArrayShape,
    formNull,
    formString,
    FunctionShape,
    HandleShape,
    ListShape,
    NumberShape,
    ObjectShape,
    PlainShape,
    ResourceShape,
    type Shape,
    type Shapes,
    SliceShape,
    UnionShape,
} from "../layout/model/shape.js";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { concat } from "../platform/format.js";

// What happens to a value between the program and a library.
class ConversionForm implements ImplicitlyCopyable {
    readonly label: string;
    // The fewest parts, and whether there can be more.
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
        return this.label === other.label;
    }
}

export type { ConversionForm };

export const convertSame = new ConversionForm("same", 0, false, null);
export const convertText = new ConversionForm("text", 0, false, null);
export const convertError = new ConversionForm("error", 0, false, null);
export const convertBytes = new ConversionForm("bytes", 0, false, null);
// Any value. Both states without one become `null`.
export const convertUnknown = new ConversionForm("unknown", 0, false, null);
export const convertData = new ConversionForm("data", 0, false, null);
export const convertNull = new ConversionForm("null", 1, false, null);
export const convertUndefined = new ConversionForm("undefined", 1, false, null);
export const convertList = new ConversionForm("list", 1, false, null);
// A list for the last input. The library gets its elements as inputs of their own.
export const convertSpread = new ConversionForm("spread", 1, false, null);
export const convertTask = new ConversionForm("task", 1, false, null);
export const convertPromise = new ConversionForm("promise", 1, false, null);
// The last part is the result.
export const convertFunction = new ConversionForm("function", 1, true, null);
// A function whose last input is a list of all inputs that are left.
export const convertRest = new ConversionForm("rest", 2, true, null);
export const convertUnion = new ConversionForm("union", 1, true, null);
// Only for a native file, where `selection/native` makes them. Bytes that nobody copies:
export const convertView = new ConversionForm("view", 0, false, null);
// A record. The conversions of its fields are those of their types.
export const convertRecord = new ConversionForm("record", 0, false, null);
export const convertSlice = new ConversionForm("slice", 1, false, null);
export const convertSequence = new ConversionForm("sequence", 1, false, null);
export const convertAsyncSequence = new ConversionForm("async sequence", 1, false, null);

export function unknown(what: string, text: string): Error {
    return new Error(concat(concat("Unknown ", what), concat(": ", text)));
}

const convertUint8ClampedArray = new ConversionForm("Uint8ClampedArray", 0, false, "uint8");
const convertInt8Array = new ConversionForm("Int8Array", 0, false, "int8");
const convertInt16Array = new ConversionForm("Int16Array", 0, false, "int16");
const convertUint16Array = new ConversionForm("Uint16Array", 0, false, "uint16");
const convertInt32Array = new ConversionForm("Int32Array", 0, false, "int32");
const convertUint32Array = new ConversionForm("Uint32Array", 0, false, "uint32");
const convertBigInt64Array = new ConversionForm("BigInt64Array", 0, false, "int64");
const convertBigUint64Array = new ConversionForm("BigUint64Array", 0, false, "uint64");
const convertFloat16Array = new ConversionForm("Float16Array", 0, false, "float16");
const convertFloat32Array = new ConversionForm("Float32Array", 0, false, "float32");
const convertFloat64Array = new ConversionForm("Float64Array", 0, false, "float64");

function formNamed(text: string): ConversionForm {
    if (text === convertUint8ClampedArray.label) {
        return convertUint8ClampedArray;
    }
    if (text === convertInt8Array.label) {
        return convertInt8Array;
    }
    if (text === convertInt16Array.label) {
        return convertInt16Array;
    }
    if (text === convertUint16Array.label) {
        return convertUint16Array;
    }
    if (text === convertInt32Array.label) {
        return convertInt32Array;
    }
    if (text === convertUint32Array.label) {
        return convertUint32Array;
    }
    if (text === convertBigInt64Array.label) {
        return convertBigInt64Array;
    }
    if (text === convertBigUint64Array.label) {
        return convertBigUint64Array;
    }
    if (text === convertFloat16Array.label) {
        return convertFloat16Array;
    }
    if (text === convertFloat32Array.label) {
        return convertFloat32Array;
    }
    if (text === convertFloat64Array.label) {
        return convertFloat64Array;
    }
    if (text === convertSame.label) {
        return convertSame;
    }
    if (text === convertText.label) {
        return convertText;
    }
    if (text === convertError.label) {
        return convertError;
    }
    if (text === convertBytes.label) {
        return convertBytes;
    }
    if (text === convertUnknown.label) {
        return convertUnknown;
    }
    if (text === convertData.label) {
        return convertData;
    }
    if (text === convertNull.label) {
        return convertNull;
    }
    if (text === convertUndefined.label) {
        return convertUndefined;
    }
    if (text === convertList.label) {
        return convertList;
    }
    if (text === convertSpread.label) {
        return convertSpread;
    }
    if (text === convertTask.label) {
        return convertTask;
    }
    if (text === convertPromise.label) {
        return convertPromise;
    }
    if (text === convertFunction.label) {
        return convertFunction;
    }
    if (text === convertRest.label) {
        return convertRest;
    }
    if (text === convertUnion.label) {
        return convertUnion;
    }
    throw unknown("conversion", text);
}

// A conversion is followed by its parts, each with its own.
export class Conversion implements ImplicitlyCopyable {
    readonly kind: ConversionForm;
    readonly parts: uint32;

    constructor(kind: ConversionForm, parts: uint32) {
        this.kind = kind;
        this.parts = parts;
    }

    // Whether the kind has this number of parts.
    complete(): boolean {
        return this.kind.open ? this.parts >= this.kind.parts : this.parts === this.kind.parts;
    }
}

export function conversionOf(text: string, parts: uint32): Conversion {
    return new Conversion(formNamed(text), parts);
}

// Conversions one after the other. Those of one owner are a run of rows.
export class Conversions {
    private rows: List<Conversion>;
    // By conversion: the position after its last part. Zero if it is not known.
    private ends: Uint32Vector;

    constructor() {
        this.rows = createList<Conversion>();
        this.ends = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 {
        return this.ends.count();
    }
    at(position: uint32): Conversion {
        return rowAt(this.rows, position);
    }

    // The conversion after this one and its parts.
    after(position: uint32): uint32 {
        return this.ends.at(position);
    }

    add(this: mut<Conversions>, conversion: Conversion): void {
        appendRow(this.rows, conversion);
        this.ends.append(0);
    }

    // The next row, whose parts follow. `close` says that all of them are there.
    open(this: mut<Conversions>, kind: ConversionForm, parts: uint32): uint32 {
        const position = this.count();
        this.add(new Conversion(kind, parts));
        return position;
    }

    close(this: mut<Conversions>, position: uint32): void {
        const end = this.count();
        this.ends.replace(position, end);
    }

    // Native unions can use a single identity row for several unchanged arms.
    partOf(union: uint32, shape: Shape): uint32 | null {
        const end = this.after(union);
        let plain: uint32 | null = null;
        let part = union + 1;
        while (part < end) {
            const kind = this.at(part).kind;
            if (belongs(shape, kind)) {
                return part;
            }
            if (kind.same(convertSame)) {
                plain = part;
            }
            part = this.after(part);
        }
        return plain;
    }

    // Whether the rows from `first` up to `last` are exactly the conversions of so many values. It finds the ends.
    measure(this: mut<Conversions>, first: uint32, last: uint32, values: uint32): boolean {
        // The parts of a conversion come after it, so their ends are known.
        for (let position = last; position > first; position -= 1) {
            const end = this.end(position - 1, last);
            if (end === null) {
                return false;
            }
            this.ends.replace(position - 1, end);
        }
        const reached = this.skip(first, values, last);
        return reached !== null && reached === last;
    }

    // The position after so many conversions, or null if there are fewer.
    private skip(from: uint32, count: uint32, last: uint32): uint32 | null {
        let position = from;
        for (let part: uint32 = 0; part < count; part += 1) {
            if (position >= last) {
                return null;
            }
            position = this.ends.at(position);
        }
        return position;
    }

    private end(position: uint32, last: uint32): uint32 | null {
        const row = rowAt(this.rows, position);
        if (!row.complete()) {
            return null;
        }
        const end = this.skip(position + 1, row.parts, last);
        return end === null || !row.kind.same(convertUnion) || this.distinct(position + 1, end) ? end : null;
    }

    // Whether the parts of a union can be told apart by the types to which they belong.
    private distinct(first: uint32, last: uint32): boolean {
        let part = first;
        while (part < last) {
            const kind = rowAt(this.rows, part).kind;
            if (kind.parts === 1 && !kind.open && !kind.same(convertList)) {
                return false;
            }
            if (kind.same(convertUnion)) {
                return false;
            }
            let other = this.ends.at(part);
            while (!kind.same(convertSame) && other < last) {
                if (rowAt(this.rows, other).kind.same(kind)) {
                    return false;
                }
                other = this.ends.at(other);
            }
            part = this.ends.at(part);
        }
        return true;
    }
}

// One choice for validation and for the adapter. A nullable union of more
// than two members keeps its type. Its inner conversion skips the null arm.
export function present(program: Program, type: TypeId): TypeId {
    return optionalPayload(program, type) ?? type;
}

function belongs(shape: Shape, kind: ConversionForm): boolean {
    if (is<PlainShape>(shape)) {
        return kind.same(convertText) && shape.form.same(formString);
    }
    const bytes = kind.same(convertBytes) || kind.same(convertView);
    if (is<ListShape>(shape)) {
        return kind.same(convertList) || (shape.packed && bytes);
    }
    if (is<SliceShape>(shape)) {
        return kind.same(convertList) || kind.same(convertSlice) || (shape.packed && bytes);
    }
    if (is<ArrayShape>(shape)) {
        return kind.same(convertList) || kind.same(convertView);
    }
    if (is<FunctionShape>(shape)) {
        return kind.same(convertFunction) || kind.same(convertRest);
    }
    if (is<ObjectShape>(shape)) {
        return kind.same(convertData) || kind.same(convertRecord);
    }
    if (is<HandleShape>(shape)) {
        return kind.same(convertUnknown);
    }
    if (!is<ResourceShape>(shape)) {
        return false;
    }
    if (kind.same(convertError)) {
        return shape.library.same(libraryError);
    }
    if (kind.same(convertTask) || kind.same(convertPromise)) {
        return shape.library.same(libraryTask);
    }
    if (kind.same(convertSequence)) {
        return shape.library.same(librarySequence);
    }
    return kind.same(convertAsyncSequence) && shape.library.same(libraryAsyncSequence);
}

class Part implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly at: uint32;

    constructor(type: TypeId, at: uint32) {
        this.type = type;
        this.at = at;
    }
}

// measure has already established the subtree bounds. Check a whole
// application before moving to the next one, even when both use one id.
export class ConversionCheck {
    private todo: List<Part>;
    private seen: Uint32Vector;
    data: IdList<TypeRow>;

    constructor(types: uint32) {
        this.todo = createList<Part>();
        this.seen = zeros(types);
        this.data = new IdList<TypeRow>();
    }

    add(this: mut<ConversionCheck>, type: TypeId, at: uint32): void {
        appendRow(this.todo, new Part(type, at));
    }

    object(this: mut<ConversionCheck>, type: TypeId): void {
        if (this.seen.at(type.position) !== 0) {
            return;
        }
        this.seen.replace(type.position, 1);
        this.data.append(type);
    }

    elements(this: mut<ConversionCheck>, shape: Shape, at: uint32): boolean {
        if (is<ListShape>(shape)) {
            this.add(shape.element, at + 1);
        } else if (is<SliceShape>(shape)) {
            this.add(shape.element, at + 1);
        } else {
            return false;
        }
        return true;
    }

    fits(this: mut<ConversionCheck>, program: Program, shapes: Shapes, rows: Conversions): boolean {
        while (rowCount(this.todo) !== 0) {
            const part = popRow(this.todo);
            if (!this.step(program, shapes, rows, part)) {
                return false;
            }
        }
        return true;
    }

    private step(this: mut<ConversionCheck>, program: Program, shapes: Shapes, rows: Conversions, part: Part): boolean {
        const row = rows.at(part.at);
        const kind = row.kind;
        if (kind.same(convertSame)) {
            return true;
        }
        const type = part.type;
        if (!shapes.closed(type)) {
            return false;
        }
        const shape = shapes.at(type);
        if (kind.same(convertNull) || kind.same(convertUndefined)) {
            if (!is<UnionShape>(shape) || !shape.nullable) {
                return false;
            }
            this.add(present(program, type), part.at + 1);
            return true;
        }
        if (kind.same(convertUnion)) {
            if (!is<UnionShape>(shape)) {
                return false;
            }
            const count = shape.nullable ? shape.count - 1 : shape.count;
            if (row.parts !== count) {
                return false;
            }
            for (let i: uint32 = 0; i < shape.count; i += 1) {
                const arm = program.types.alternative(type, i);
                if (shapes.form(arm).same(formNull)) {
                    continue;
                }
                const child = rows.partOf(part.at, shapes.at(arm));
                if (child === null) {
                    return false;
                }
                this.add(arm, child);
            }
            return true;
        }
        const lane = kind.element;
        if (lane !== null) {
            if (!is<ListShape | SliceShape>(shape)) {
                return false;
            }
            const element = shapes.at(is<ListShape>(shape) ? shape.element : shape.element);
            return is<NumberShape>(element) && element.domain.name() === lane;
        }
        if (!belongs(shape, kind)) {
            return false;
        }
        if (kind.same(convertData)) {
            this.object(type);
        } else if (kind.same(convertFunction) || kind.same(convertRest)) {
            return this.callback(program, shapes, rows, part);
        } else if (kind.same(convertList)) {
            return this.elements(shape, part.at);
        } else if (kind.same(convertPromise) || kind.same(convertTask)) {
            this.add(program.types.argument(type, 0), part.at + 1);
        }
        return true;
    }

    private callback(
        this: mut<ConversionCheck>,
        program: Program,
        shapes: Shapes,
        rows: Conversions,
        part: Part,
    ): boolean {
        const row = rows.at(part.at);
        const count = program.types.parameterCount(part.type);
        if (row.parts !== count + 1) {
            return false;
        }
        let at = part.at + 1;
        for (let i: uint32 = 0; i < count; i += 1) {
            const input = program.types.parameterType(part.type, i);
            if (row.kind.same(convertRest) && i + 1 === count) {
                if (!is<ListShape>(shapes.at(input)) || !rows.at(at).kind.same(convertList)) {
                    return false;
                }
            }
            this.add(input, at);
            at = rows.after(at);
        }
        this.add(program.types.resultType(part.type), at);
        return true;
    }
}
