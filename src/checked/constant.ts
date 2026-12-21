import { issueCredential } from "../platform/identity.js";
import type { NumericKind } from "../model/core.js";
import { Error, invalidRange, isUint32, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";
import type { Aggregate, ConstantProjection } from "../types/value.js";
import type { ProgramData } from "./data.js";
import type { TypeRef } from "./references.js";

function numericBits(value: ConstantProjection): NumericBits {
    if (value === "Absence" || value === true || value === false || value.kind !== "Number") throw new Error("Not a numeric constant");
    return value.bits;
}

function elements(value: ConstantProjection): borrow<Aggregate> {
    if (value === "Absence" || value === true || value === false || (value.kind !== "FixedArray" && value.kind !== "Nominal")) {
        throw new Error("Not a composite constant");
    }
    return value.subject;
}

export class CheckedConstant {
    readonly #data: borrow<ProgramData>;
    readonly #value: ConstantProjection;

    constructor(data: ProgramData, value: owned<ConstantProjection>) {
        this.#data = data;
        this.#value = value;
    }

    kind(): NumericKind | "String" | "Boolean" | "Absence" | "Fin" | "FixedArray" | "Nominal" {
        const value = this.#value;
        if (value === "Absence") return value;
        if (value === true || value === false) return "Boolean";
        if (value.kind === "Text") return "String";
        return value.kind === "Number" ? value.domain : value.kind;
    }

    type(): TypeRef {
        const value = this.#value;
        const type = value === "Absence" || value === true || value === false
            || value.kind === "Number" || value.kind === "Text" || value.kind === "Fin"
            ? this.#data.headers.types().valueType(value) : value.subject.type;
        return issueCredential(this.#data.refs.type, type.index());
    }

    text(): string {
        const value = this.#value;
        if (value === "Absence" || value === true || value === false || value.kind !== "Text") throw new Error("Not a string constant");
        return value.value;
    }

    boolean(): boolean {
        const value = this.#value;
        if (value !== true && value !== false) throw new Error("Not a boolean constant");
        return value;
    }

    high(): uint32 { return numericBits(this.#value).high; }
    low(): uint32 { return numericBits(this.#value).low; }

    index(): uint32 {
        const value = this.#value;
        if (value === "Absence" || value === true || value === false || value.kind !== "Fin") throw new Error("Not a bounded index");
        return value.index;
    }

    count(): uint32 { return elements(this.#value).count; }

    at(position: uint32): CheckedConstant {
        if (!isUint32(position)) invalidRange("Invalid constant position");
        return new CheckedConstant(this.#data, elements(this.#value).constantAt(position));
    }
}
