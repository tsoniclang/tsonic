type uint32 = number;
type mut<T> = T;

export class PairIndex {
    private readonly brand: void;
    constructor();
    lookup(left: uint32, right: uint32): uint32 | null;
    pop(this: mut<PairIndex>): void;
    leftAt(row: uint32): uint32;
    rightAt(row: uint32): uint32;
    valueAt(row: uint32): uint32;
    insert(this: mut<PairIndex>, left: uint32, right: uint32, value: uint32): uint32 | null;
    count(): uint32;
}

export class TextIndex {
    private readonly brand: void;
    constructor(limit: uint32);
    lookup(key: string): uint32 | null;
    intern(this: mut<TextIndex>, key: string): uint32 | null;
    key(index: uint32): string;
    count(): uint32;
}

export class Uint32Vector {
    private readonly brand: void;
    constructor(limit: uint32);
    count(): uint32;
    at(index: uint32): uint32;
    append(this: mut<Uint32Vector>, value: uint32): void;
    extend(this: mut<Uint32Vector>, count: uint32): void;
    clear(this: mut<Uint32Vector>): void;
}
