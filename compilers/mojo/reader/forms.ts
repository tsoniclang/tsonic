// The form of a type of Mojo in Tsonic, for an input and for a result, with the conversion that it needs.
// Not here: whether a function can be described at all (`describe`), the call (`src/emit/library`).
// Design: LLD 06 section 5.
import { DocParameter } from "./document";
import { has } from "./homes";
import { TypeText } from "./signatures";

// `text` is the type as Tsonic writes it. `conversion` is the type of Mojo that a call puts around the value, or empty.
export class Form {
    readonly text: string;
    readonly conversion: string;

    constructor(text: string, conversion: string) {
        this.text = text;
        this.conversion = conversion;
    }
}

// Why something is left out of a description, as the end of a sentence that begins with the name.
export class Omission {
    readonly reason: string;
    // Whether an input can be no value of a program. Then no call can mean the function.
    readonly apart: boolean;

    constructor(reason: string, apart: boolean) {
        this.reason = reason;
        this.apart = apart;
    }
}

export const wholeNumbers: string[] = [
    "Int8",
    "Int16",
    "Int32",
    "Int64",
    "Int128",
    "UInt8",
    "UInt16",
    "UInt32",
    "UInt64",
    "UInt128",
];
export const floats: string[] = ["Float16", "BFloat16", "Float32", "Float64"];

function noForm(type: TypeText): Omission {
    return new Omission(`the type ${type.text()} has no form in Tsonic`, true);
}

// Whether a value of the type is copied like a number.
function plain(type: TypeText): boolean {
    return type.name !== "String" && type.name !== "StringSpan" && type.inputs.len() === 0;
}

// The types that are the same on both sides, and `null` for every other one.
function same(type: TypeText): string | null {
    const name = type.name;
    if (type.inputs.len() === 0) {
        if (name === "Bool") {
            return "boolean";
        }
        if (name === "String") {
            return "string";
        }
        if (has(wholeNumbers, name) || has(floats, name)) {
            return name.toLowercase();
        }
        return null;
    }
    const inside = same(type.inputs[0]);
    if (inside === null) {
        return null;
    }
    const around = inside.endsWith("| null") ? `(${inside})` : inside;
    if (name === "List" && type.inputs.len() === 1) {
        return `${around}[]`;
    }
    if (name === "Array" && type.inputs.len() === 2) {
        return `${around}[${type.inputs[1].name}]`;
    }
    return name === "Optional" && type.inputs.len() === 1 && !inside.endsWith("| null") ? `${inside} | null` : null;
}

// A whole number of Mojo is another type than the one with 64 bits.
function counted(type: TypeText): Form | null {
    if (type.name === "Int") {
        return new Form("int64", "Int");
    }
    return type.name === "UInt" ? new Form("uint64", "UInt") : null;
}

// The binding of a span is read. Only the origin determines which elements can be changed.
// Mojo doc leaves out an inferred underscore. An explicit parameter must have the right bound.
export function acceptsSpan(type: TypeText, parameters: DocParameter[], mutable: boolean): boolean {
    const alias = mutable ? "MutSpan" : "ImmSpan";
    if (type.name !== "Span" && type.name !== alias) {
        return false;
    }
    if (type.inputs.len() === 1) {
        return !mutable || type.name === alias;
    }
    if (type.inputs.len() !== 2) {
        return false;
    }
    const origin = type.inputs[1].name;
    if (origin === (mutable ? "MutUnsafeAnyOrigin" : "ImmUnsafeAnyOrigin")) {
        return true;
    }
    for (const parameter of parameters) {
        if (parameter.name === origin) {
            return parameter.inferred && parameter.bound === (mutable ? "MutOrigin" : "ImmOrigin");
        }
    }
    return false;
}

// `convention` is that of `DocInput`.
export function inputForm(type: TypeText, convention: string, parameters: DocParameter[]): Form | Omission {
    if (convention !== "imm" && convention !== "mut" && convention !== "var") {
        return new Omission(`the input is ${convention}`, false);
    }
    const number = counted(type);
    if (number !== null) {
        return convention === "mut" ? noForm(type) : move(number);
    }
    if (convention === "imm" && type.name === "StringSpan") {
        return new Form("string", "StringSpan");
    }
    if (convention === "imm" && acceptsSpan(type, parameters, false)) {
        const item = same(type.inputs[0]);
        return item === null ? noForm(type) : new Form(`Slice<${item}>`, "");
    }
    const text = same(type);
    if (text === null) {
        return noForm(type);
    }
    if (convention === "mut") {
        return new Form(`mut<${text}>`, "");
    }
    const lent = convention === "imm" && (type.name !== "Optional" || plain(type.inputs[0]));
    return new Form(lent || plain(type) ? text : `owned<${text}>`, "");
}

export function resultForm(type: TypeText): Form | Omission {
    const number = counted(type);
    if (number !== null) {
        return move(number);
    }
    if (type.name === "NoneType") {
        return new Form("void", "");
    }
    if (type.name === "StringSpan") {
        return new Form("string", "StringSpan");
    }
    const text = same(type);
    return text === null ? new Omission(`its result ${type.text()} has no form in Tsonic`, false) : new Form(text, "");
}
