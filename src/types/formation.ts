import { TypeId } from "../model/ids.js";
import { isUint32, type mut, type uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";

export type PrimitiveKind = "Void" | "Boolean" | "String" | "Never" | "Absence";
export type TypeKind = PrimitiveKind | "Callable";

export class Parameters {
    private slots = new Uint32Vector(0xffff_ffff);

    clear(this: mut<Parameters>): void { this.slots.clear(); }
    append(this: mut<Parameters>, type: TypeId): void { this.slots.append(type.index()); }
    count(): uint32 { return this.slots.count(); }
    at(position: uint32): TypeId { return new TypeId(this.slots.at(position)); }
}

class Signature {
    readonly domain: uint32;
    readonly start: uint32;
    readonly count: uint32;
    readonly result: TypeId;

    constructor(domain: uint32, start: uint32, count: uint32, result: TypeId) {
        this.domain = domain;
        this.start = start;
        this.count = count;
        this.result = result;
    }
}

class TypeRow {
    readonly kind: TypeKind;
    readonly signature: Signature | null;

    constructor(kind: TypeKind, signature: Signature | null) {
        this.kind = kind;
        this.signature = signature;
    }
}

export class Types {
    private rows = new List<TypeRow>();
    private primitives = new List<TypeId>();
    private prefixes = new PairIndex();
    private signatures = new PairIndex();
    private slots = new Parameters();

    count(): uint32 { return this.rows.count(); }
    kind(id: TypeId): TypeKind { return this.rows.at(id.index()).kind; }

    private signature(id: TypeId): Signature {
        const row = this.rows.at(id.index()).signature;
        if (row === null) throw new Error("Expected callable type");
        return row;
    }

    resultType(id: TypeId): TypeId { return this.signature(id).result; }
    domain(id: TypeId): uint32 { return this.signature(id).domain; }
    parameterCount(id: TypeId): uint32 { return this.signature(id).count; }

    parameterType(id: TypeId, position: uint32): TypeId {
        const signature = this.signature(id);
        if (!isUint32(position) || position >= signature.count) throw new RangeError("Invalid parameter position");
        return this.slots.at(signature.start + position);
    }

    primitive(this: mut<Types>, kind: PrimitiveKind): TypeId {
        for (let position: uint32 = 0; position < this.primitives.count(); position += 1) {
            const primitive = this.primitives.at(position);
            if (this.kind(primitive) === kind) return primitive;
        }
        const id = new TypeId(this.count());
        this.rows.append(new TypeRow(kind, null));
        this.primitives.append(id);
        return id;
    }

    callable(this: mut<Types>, parameters: Parameters, result: TypeId): TypeId {
        this.kind(result);
        let domain: uint32 = 0;
        for (let position: uint32 = 0; position < parameters.count(); position += 1) {
            const type = parameters.at(position);
            this.kind(type);
            const next = this.prefixes.count() + 1;
            domain = this.prefixes.insert(domain, type.index(), next) ?? next;
        }
        const index = this.count();
        const known = this.signatures.insert(domain, result.index(), index);
        if (known !== null) return new TypeId(known);
        const signature = new Signature(domain, this.slots.count(), parameters.count(), result);
        for (let position: uint32 = 0; position < parameters.count(); position += 1) {
            this.slots.append(parameters.at(position));
        }
        this.rows.append(new TypeRow("Callable", signature));
        return new TypeId(index);
    }
}
