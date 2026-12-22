import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { ConstantKind } from "../platform/vocabulary.js";
import { issueCredential } from "../platform/identity.js";
import { kindAbsence, numeric } from "../model/type-kinds.js";
import { numericName } from "../model/type-names.js";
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

class CheckedConstantFields {
    readonly data: borrow<ProgramData>;
    readonly value: ConstantValue;

    constructor(data: ProgramData, value: owned<ConstantValue>) {
        this.data = data;
        this.value = value;
    }
}

export class CheckedConstant {
    private readonly slot: PrivateRecord<CheckedConstantFields>;

    constructor(data: ProgramData, value: owned<ConstantValue>) {
        this.slot = storeRecord("CheckedConstant", new CheckedConstantFields(data, value));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): ConstantKind {
        const view = readRecord(this, this.slot, "CheckedConstant");
        const scalar = constantScalar(view.value);
        if (scalar !== null) {
            const domain = numeric(scalar.kind);
            if (domain !== null) return numericName(domain);
            return scalar.kind.same(kindAbsence) ? "Absence" : "Boolean";
        }
        const product = constantAggregate(view.value);
        if (product !== null) return product.array ? "FixedArray" : "Nominal";
        return constantFin(view.value) === null ? "String" : "Fin";
    }

    type(): TypeRef {
        const view = readRecord(this, this.slot, "CheckedConstant");
        const type = view.data.headers.types().constantType(view.value);
        return issueCredential(view.data.refs.type, type.position);
    }

    text(): string {
        const text = constantText(readRecord(this, this.slot, "CheckedConstant").value);
        if (text === null) throw new Error("Not a string constant");
        return text;
    }

    boolean(): boolean {
        const scalar = constantScalar(readRecord(this, this.slot, "CheckedConstant").value);
        const value = scalar === null ? null : scalar.booleanValue();
        if (value === null) throw new Error("Not a boolean constant");
        return value;
    }

    high(): uint32 { return numericBits(readRecord(this, this.slot, "CheckedConstant").value).high; }
    low(): uint32 { return numericBits(readRecord(this, this.slot, "CheckedConstant").value).low; }

    index(): uint32 {
        const value = constantFin(readRecord(this, this.slot, "CheckedConstant").value);
        if (value === null) throw new Error("Not a bounded index");
        return value.index;
    }

    count(): uint32 {
        const view = readRecord(this, this.slot, "CheckedConstant");
        return elements(view.data, view.value).count;
    }

    at(position: owned<uint32>): CheckedConstant {
        const view = readRecord(this, this.slot, "CheckedConstant");
        if (!isUint32(position)) invalidRange("Invalid constant position");
        return new CheckedConstant(view.data, elements(view.data, view.value).constantAt(position));
    }
}
