import { Cursor } from "./bytes";
import { Document } from "./document";
import { qualified } from "./identity";

export class Type {
    name: string;
    args: Type[];
    reference: boolean;
    value: boolean;
    definition: uint32;
    variable: string;

    parameter(): boolean {
        return !this.variable.isEmpty();
    }

    constructor(name: string) {
        this.name = name;
        this.args = [];
        this.reference = false;
        this.value = false;
        this.definition = 0;
        this.variable = "";
    }

    native(): string {
        let types: string[] = [];
        for (const arg of this.args) {
            types.push(arg.native());
        }
        return (this.reference ? "&" : "") + this.name + (types.len() === 0 ? "" : "<" + types.join(",") + ">");
    }
}

export function named(doc: Document, id: uint32): string {
    if (id === 0) {
        return "";
    }
    if ((id & 3) === 0) {
        return qualified(doc, 2, id >> 2);
    }
    if ((id & 3) === 1) {
        return qualified(doc, 1, id >> 2);
    }
    return "";
}

export function decode(doc: Document, cursor: mut<Cursor>, depth: uint32): Type {
    if (depth > 48) {
        throw new Error("Signature nesting limit");
    }
    const tag = cursor.take();
    const primitive: string[] = [
        "",
        "Void",
        "Boolean",
        "Char",
        "SByte",
        "Byte",
        "Int16",
        "UInt16",
        "Int32",
        "UInt32",
        "Int64",
        "UInt64",
        "Single",
        "Double",
        "String",
    ];
    if (tag > 0 && tag < primitive.len()) {
        return new Type("System." + primitive[tag]);
    }
    if (tag === 24 || tag === 25) {
        return new Type(tag === 24 ? "System.IntPtr" : "System.UIntPtr");
    }
    if (tag === 28) {
        return new Type("System.Object");
    }
    if (tag === 19 || tag === 30) {
        let variable = new Type((tag === 19 ? "T" : "M") + `${cursor.number()}`);
        variable.variable = tag === 19 ? "type" : "method";
        return move(variable);
    }
    // Decode pointers so an unavailable overload still has an arity.
    if (tag === 15) {
        let pointer = new Type("*");
        pointer.args.push(decode(doc, cursor, depth + 1));
        return move(pointer);
    }
    if (tag === 16) {
        let ref = decode(doc, cursor, depth + 1);
        ref.reference = true;
        return move(ref);
    }
    if (tag === 29) {
        let array = new Type("Array");
        array.args.push(decode(doc, cursor, depth + 1));
        return move(array);
    }
    if (tag === 32) {
        cursor.number();
        return decode(doc, cursor, depth + 1);
    }
    if (tag !== 17 && tag !== 18 && tag !== 21) {
        throw new Error(`Unsupported signature element ${tag}`);
    }
    const kind = tag === 21 ? cursor.take() : tag;
    if (kind !== 17 && kind !== 18) {
        throw new Error("Invalid constructed type");
    }
    const id = cursor.number();
    const name = named(doc, id);
    if (name.isEmpty()) {
        throw new Error("Unsupported type specification");
    }
    let result = new Type(name);
    result.definition = id;
    result.value = kind === 17;
    if (tag === 21) {
        const count = cursor.number();
        for (let i: uint32 = 0; i < count; i += 1) {
            result.args.push(decode(doc, cursor, depth + 1));
        }
    }
    return move(result);
}

// Custom modifiers precede BYREF in a method result. A required
// modifier elsewhere still belongs to the unsupported signature case.
function readResult(doc: Document, cursor: mut<Cursor>): boolean {
    let read = false;
    while (cursor.at < cursor.end) {
        const tag = cursor.bytes.byte(cursor.at);
        if (tag !== 31 && tag !== 32) {
            break;
        }
        cursor.take();
        const id = cursor.number();
        if (tag === 31) {
            if (read || (id & 3) !== 1 || named(doc, id) !== "System.Runtime.InteropServices.InAttribute") {
                throw new Error("Unsupported required result modifier");
            }
            read = true;
        }
    }
    return read;
}

export class Signature {
    readonly convention: uint32;
    readonly generic: uint32;
    readonly result: Type;
    readonly readResult: boolean;
    inputs: Type[];
    native(): string {
        let parameters: string[] = [];
        for (const input of this.inputs) {
            parameters.push(input.native());
        }
        return `${this.convention}/${this.generic}(${parameters.join(",")}):${this.readResult ? "readonly" : ""}${this.result.native()}`;
    }

    constructor(doc: Document, method: uint32) {
        let cursor = doc.blob(doc.get(6, method, 4));
        this.convention = cursor.take();
        if ((this.convention & 15) !== 0) {
            throw new Error("Unsupported calling convention");
        }
        this.generic = (this.convention & 16) === 0 ? 0 : cursor.number();
        const count = cursor.number();
        this.readResult = readResult(doc, cursor);
        this.result = decode(doc, cursor, 0);
        if (this.readResult && !this.result.reference) {
            throw new Error("InAttribute requires a byref result");
        }
        this.inputs = [];
        for (let i: uint32 = 0; i < count; i += 1) {
            this.inputs.push(decode(doc, cursor, 0));
        }
        if (cursor.at !== cursor.end) {
            throw new Error("Trailing method signature");
        }
    }
}

export function fieldType(doc: Document, row: uint32): Type {
    let cursor = doc.blob(doc.get(4, row, 2));
    if (cursor.take() !== 6) {
        throw new Error("Invalid field signature");
    }
    let value = decode(doc, cursor, 0);
    if (cursor.at !== cursor.end || value.reference) {
        throw new Error("Unsupported field signature");
    }
    return move(value);
}
