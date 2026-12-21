import { issueCredential } from "../platform/identity.js";
import type { NumericKind } from "../model/core.js";
import { Error, invalidRange, isUint32, type borrow, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";
import { type Aggregate, aggregate, type ConstantValue, constantValue } from "../types/value.js";
import type { ProgramData } from "./data.js";
import type { TypeRef } from "./references.js";

export class CheckedConstant {
    readonly #data: borrow<ProgramData>;
    readonly #value: ConstantValue;

    constructor(data: ProgramData, value: ConstantValue) {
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

    #bits(): NumericBits {
        const value = this.#value;
        if (value === "Absence" || value === true || value === false || value.kind !== "Number") throw new Error("Not a numeric constant");
        return value.bits;
    }

    high(): uint32 { return this.#bits().high; }
    low(): uint32 { return this.#bits().low; }

    index(): uint32 {
        const value = this.#value;
        if (value === "Absence" || value === true || value === false || value.kind !== "Fin") throw new Error("Not a bounded index");
        return value.index;
    }

    #elements(): borrow<Aggregate> {
        const value = aggregate(this.#value);
        if (value === null) throw new Error("Not a composite constant");
        return value;
    }

    count(): uint32 { return this.#elements().count; }

    at(position: uint32): CheckedConstant {
        if (!isUint32(position)) invalidRange("Invalid constant position");
        const value = constantValue(this.#elements().read(position));
        if (value === null) throw new Error("Missing published constant slot");
        return new CheckedConstant(this.#data, value);
    }
}
