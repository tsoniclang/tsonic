import { Error, Fin, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

export const primitiveCount: uint32 = 15;

export function primitiveSlot(ordinal: uint32): Fin<primitiveCount> {
    const slot = Fin.from<primitiveCount>(ordinal);
    if (slot === null) throw new Error("Expected primitive");
    return slot;
}

// Primitive and library slots are dense within their respective interning tables.
export class Kind implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 34) throw new Error("Unknown type kind");
        this.code = code;
    }

    same(other: Kind): boolean { return this.code === other.code; }
    numeric(): boolean { return this.code < 10; }
    collection(): boolean { return this.code === 15 || this.code === 16; }
    library(): boolean { return this.code >= 15 && this.code < 25; }

    ordinal(): uint32 { return this.code; }

    librarySlot(): uint32 {
        if (!this.library()) throw new Error("Expected library type");
        return this.code - 15;
    }
}

export const kindInt8 = new Kind(0);
export const kindInt16 = new Kind(1);
export const kindInt32 = new Kind(2);
export const kindInt64 = new Kind(3);
export const kindUInt8 = new Kind(4);
export const kindUInt16 = new Kind(5);
export const kindUInt32 = new Kind(6);
export const kindUInt64 = new Kind(7);
export const kindFloat32 = new Kind(8);
export const kindFloat64 = new Kind(9);
export const kindBoolean = new Kind(10);
export const kindString = new Kind(11);
export const kindNever = new Kind(12);
export const kindAbsence = new Kind(13);
export const kindVoid = new Kind(14);
export const kindFixedArray = new Kind(15);
export const kindFin = new Kind(16);
export const kindShared = new Kind(17);
export const kindWeak = new Kind(18);
export const kindAtomic = new Kind(19);
export const kindMutex = new Kind(20);
export const kindGuard = new Kind(21);
export const kindTask = new Kind(22);
export const kindSequence = new Kind(23);
export const kindError = new Kind(24);
export const kindSelf = new Kind(25);
export const kindTypeConstructor = new Kind(26);
export const kindStaticValue = new Kind(27);
export const kindCallable = new Kind(28);
export const kindVariable = new Kind(29);
export const kindUnion = new Kind(30);
export const kindNominal = new Kind(31);
export const kindInterface = new Kind(32);
export const kindApplication = new Kind(33);
export const kindWildcard = new Kind(34);

export class NumericDomain implements ImplicitlyCopyable {
    readonly kind: Kind;

    constructor(kind: Kind) {
        if (!kind.numeric()) throw new Error("Expected numeric type");
        this.kind = kind;
    }

    same(other: NumericDomain): boolean { return this.kind.same(other.kind); }
}

export const domainInt8 = new NumericDomain(kindInt8);
export const domainInt16 = new NumericDomain(kindInt16);
export const domainInt32 = new NumericDomain(kindInt32);
export const domainInt64 = new NumericDomain(kindInt64);
export const domainUInt8 = new NumericDomain(kindUInt8);
export const domainUInt16 = new NumericDomain(kindUInt16);
export const domainUInt32 = new NumericDomain(kindUInt32);
export const domainUInt64 = new NumericDomain(kindUInt64);
export const domainFloat32 = new NumericDomain(kindFloat32);
export const domainFloat64 = new NumericDomain(kindFloat64);

export function numeric(kind: Kind): NumericDomain | null {
    if (!kind.numeric()) return null;
    if (kind.same(kindInt8)) return domainInt8;
    if (kind.same(kindInt16)) return domainInt16;
    if (kind.same(kindInt32)) return domainInt32;
    if (kind.same(kindInt64)) return domainInt64;
    if (kind.same(kindUInt8)) return domainUInt8;
    if (kind.same(kindUInt16)) return domainUInt16;
    if (kind.same(kindUInt32)) return domainUInt32;
    if (kind.same(kindUInt64)) return domainUInt64;
    if (kind.same(kindFloat32)) return domainFloat32;
    if (kind.same(kindFloat64)) return domainFloat64;
    throw new Error("Missing numeric domain");
}

export function atomicDomain(kind: Kind): boolean {
    return kind.same(kindBoolean) || (kind.numeric() && !kind.same(kindFloat32) && !kind.same(kindFloat64));
}
