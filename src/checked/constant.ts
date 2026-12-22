import { issueCredential } from "../platform/identity.js";
import { kindAbsence, numeric } from "../model/type-kinds.js";
import { numericName, type NumericKind } from "../model/type-names.js";
import { Error, invalidRange, isUint32, type borrow, type owned, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";
import { constantAggregate, constantFin, constantScalar, constantText, type Aggregate, type ConstantValue } from "../types/value.js";
import type { ProgramData } from "./data.js";
import type { TypeRef } from "./references.js";

function numericBits(value: ConstantValue): NumericBits {
    const scalar = constantScalar(value);
    if (scalar === null || !scalar.kind.numeric()) throw new Error("Not a numeric constant");
    return scalar.bits;
}

function elements(data: ProgramData, value: owned<ConstantValue>): borrow<Aggregate> {
    const product = constantAggregate(value);
    if (product === null) throw new Error("Not a composite constant");
    return data.bodies.constants.at(product);
}

export class CheckedConstant {
    readonly #data: borrow<ProgramData>;
    readonly #value: ConstantValue;

    constructor(data: ProgramData, value: owned<ConstantValue>) {
        this.#data = data;
        this.#value = value;
    }

    kind(): NumericKind | "String" | "Boolean" | "Absence" | "Fin" | "FixedArray" | "Nominal" {
        const scalar = constantScalar(this.#value);
        if (scalar !== null) {
            const domain = numeric(scalar.kind);
            if (domain !== null) return numericName(domain);
            return scalar.kind.same(kindAbsence) ? "Absence" : "Boolean";
        }
        const product = constantAggregate(this.#value);
        if (product !== null) return product.array ? "FixedArray" : "Nominal";
        return constantFin(this.#value) === null ? "String" : "Fin";
    }

    type(): TypeRef {
        const type = this.#data.headers.types().constantType(this.#value);
        return issueCredential(this.#data.refs.type, type.index());
    }

    text(): string {
        const text = constantText(this.#value);
        if (text === null) throw new Error("Not a string constant");
        return text;
    }

    boolean(): boolean {
        const scalar = constantScalar(this.#value);
        const value = scalar === null ? null : scalar.booleanValue();
        if (value === null) throw new Error("Not a boolean constant");
        return value;
    }

    high(): uint32 { return numericBits(this.#value).high; }
    low(): uint32 { return numericBits(this.#value).low; }

    index(): uint32 {
        const value = constantFin(this.#value);
        if (value === null) throw new Error("Not a bounded index");
        return value.index;
    }

    count(): uint32 { return elements(this.#data, this.#value).count; }

    at(position: uint32): CheckedConstant {
        if (!isUint32(position)) invalidRange("Invalid constant position");
        return new CheckedConstant(this.#data, elements(this.#data, this.#value).constantAt(position));
    }
}
