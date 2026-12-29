/** [lld]
 * Data and work: The number types, library types and capabilities of the language
 * Resolve Add, Subtract, Multiply, Divide and Remainder in lang:capabilities by declaration identity.
 * Use the corresponding binary slot of lang:arithmetic through aliases and re-exports.
 * Excludes: type interning
 */

import { design } from "../../design.js";
import type {
    NumericKind,
    TypeKind,
    ThreadCapability as ThreadName,
    TransferCapability as TransferName,
} from "../../platform/vocabulary.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

export class NumericDomain implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
    same(other: NumericDomain): boolean {
        design();
    }
    name(): string {
        design();
    }
    label(): NumericKind {
        design();
    }
}

export const domainInt8 = new NumericDomain(0);
export const domainInt16 = new NumericDomain(1);
export const domainInt32 = new NumericDomain(2);
export const domainInt64 = new NumericDomain(3);
export const domainInt128 = new NumericDomain(4);
export const domainUInt8 = new NumericDomain(5);
export const domainUInt16 = new NumericDomain(6);
export const domainUInt32 = new NumericDomain(7);
export const domainUInt64 = new NumericDomain(8);
export const domainUInt128 = new NumericDomain(9);
export const domainFloat16 = new NumericDomain(10);
export const domainBFloat16 = new NumericDomain(11);
export const domainFloat32 = new NumericDomain(12);
export const domainFloat64 = new NumericDomain(13);
export const numericTypes: uint32 = 14;

export function domainAt(position: uint32): NumericDomain {
    design();
}

export class Library implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
    same(other: Library): boolean {
        design();
    }
    name(): TypeKind {
        design();
    }
    arity(): uint32 {
        design();
    }
    constructible(): boolean {
        design();
    }
}

export const libraryArray = new Library(14);
export const libraryList = new Library(15);
export const librarySlice = new Library(16);
export const libraryTask = new Library(17);
export const librarySequence = new Library(18);
export const libraryAsyncSequence = new Library(19);
export const libraryError = new Library(20);
export const libraryBlock = new Library(21);
export const libraryUnsafeCell = new Library(22);
export const libraryWord = new Library(23);

export class Primitive implements ImplicitlyCopyable {
    readonly name: string;
    readonly carrier: Library;
    readonly count: uint32;
    readonly raw: boolean;

    constructor(name: string, carrier: Library, count: uint32, raw: boolean) {
        this.name = name;
        this.carrier = carrier;
        this.count = count;
        this.raw = raw;
    }

    same(other: Primitive): boolean {
        design();
    }
}

export const primAllocate = new Primitive("allocate", libraryBlock, 1, false);
export const primCapacity = new Primitive("capacity", libraryBlock, 1, false);
export const primPut = new Primitive("put", libraryBlock, 3, true);
export const primRead = new Primitive("read", libraryBlock, 2, true);
export const primEdit = new Primitive("edit", libraryBlock, 2, true);
export const primTake = new Primitive("take", libraryBlock, 2, true);
export const primEnd = new Primitive("end", libraryBlock, 2, true);
export const primTransfer = new Primitive("transfer", libraryBlock, 5, true);
export const primSlide = new Primitive("slide", libraryBlock, 4, true);
export const primFree = new Primitive("free", libraryBlock, 1, true);
export const primEnclose = new Primitive("enclose", libraryUnsafeCell, 1, false);
export const primOpen = new Primitive("open", libraryUnsafeCell, 1, false);
export const primExclusive = new Primitive("exclusive", libraryUnsafeCell, 1, false);
export const primAccess = new Primitive("access", libraryUnsafeCell, 1, true);
export const primInspect = new Primitive("inspect", libraryUnsafeCell, 1, true);
export const primInit = new Primitive("init", libraryWord, 1, false);
export const primLoad = new Primitive("load", libraryWord, 1, false);
export const primStore = new Primitive("store", libraryWord, 2, false);
export const primExchange = new Primitive("exchange", libraryWord, 2, false);
export const primCompareExchange = new Primitive("compareExchange", libraryWord, 3, false);
export const primFetchAdd = new Primitive("fetchAdd", libraryWord, 2, false);
export const standardTypes: uint32 = 24;

export function libraryAt(position: uint32): Library {
    design();
}

export class PlainCapability implements ImplicitlyCopyable {
    readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
}

export const plainStorage = new PlainCapability("Plain");

export class ThreadCapability implements ImplicitlyCopyable {
    readonly name: ThreadName;
    readonly send: boolean;

    constructor(name: ThreadName, send: boolean) {
        this.name = name;
        this.send = send;
    }
}

export const sendable = new ThreadCapability("Send", true);
export const shareable = new ThreadCapability("Sync", false);

export class TransferCapability implements ImplicitlyCopyable {
    readonly name: TransferName;

    constructor(name: TransferName) {
        this.name = name;
    }

    same(other: TransferCapability): boolean {
        design();
    }
    implicit(): boolean {
        design();
    }
}

export const copyable = new TransferCapability("Clone");
export const implicitlyCopyable = new TransferCapability("Copy");
