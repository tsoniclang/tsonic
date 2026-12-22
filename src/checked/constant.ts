import { issueCredential } from "../platform/identity.js";
import { numericName, type NumericKind } from "../model/type-names.js";
import { Error, invalidRange, isUint32, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";
import type { Aggregate, ConstantValue } from "../types/value.js";
import type { ProgramData } from "./data.js";
import type { TypeRef } from "./references.js";

function numericBits(value: ConstantValue): NumericBits {
    if (value === "Absence" || value === true || value === false || value.kind !== "Number") throw new Error("Not a numeric constant");
    return value.bits;
}

function elements(data: ProgramData, value: owned<ConstantValue>): borrow<Aggregate> {
    if (value === "Absence" || value === true || value === false || (value.kind !== "FixedArray" && value.kind !== "Nominal")) {
        throw new Error("Not a composite constant");
    }
    return data.bodies.constants.at(value);
}

export class CheckedConstant {
    readonly #data: borrow<ProgramData>;
    readonly #value: ConstantValue;

    constructor(data: ProgramData, value: owned<ConstantValue>) {
        this.#data = data;
        this.#value = value;
    }

    kind(): NumericKind | "String" | "Boolean" | "Absence" | "Fin" | "FixedArray" | "Nominal" {
        const value = this.#value;
        if (value === "Absence") return value;
        if (value === true || value === false) return "Boolean";
        if (value.kind === "Text") return "String";
        return value.kind === "Number" ? numericName(value.domain) : value.kind;
    }

    type(): TypeRef {
        const type = this.#data.headers.types().valueType(this.#value);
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

    count(): uint32 { return elements(this.#data, this.#value).count; }

    at(position: uint32): CheckedConstant {
        if (!isUint32(position)) invalidRange("Invalid constant position");
        return new CheckedConstant(this.#data, elements(this.#data, this.#value).constantAt(position));
    }
}
