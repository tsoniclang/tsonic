import type { NumericKind, TypeKind, ThreadCapability as ThreadName, TransferCapability as TransferName } from "../../platform/vocabulary.js";
import { Error, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";

// Positions in the standard vocabulary are also the bit indices of number sets.
export class NumericDomain implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
    same(other: NumericDomain): boolean { return this.position === other.position; }
    name(): string { return spellingOf(this).name; }
    label(): NumericKind { return spellingOf(this).label; }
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
    if (position >= numericTypes) throw new Error("Expected a numeric type");
    return new NumericDomain(position);
}

class NumericSpelling implements ImplicitlyCopyable {
    readonly name: string;
    readonly label: NumericKind;
    constructor(name: string, label: NumericKind) { this.name = name; this.label = label; }
}

function spellingOf(domain: NumericDomain): NumericSpelling {
    if (domain.same(domainInt8)) return new NumericSpelling("int8", "Int8");
    if (domain.same(domainInt16)) return new NumericSpelling("int16", "Int16");
    if (domain.same(domainInt32)) return new NumericSpelling("int32", "Int32");
    if (domain.same(domainInt64)) return new NumericSpelling("int64", "Int64");
    if (domain.same(domainInt128)) return new NumericSpelling("int128", "Int128");
    if (domain.same(domainUInt8)) return new NumericSpelling("uint8", "UInt8");
    if (domain.same(domainUInt16)) return new NumericSpelling("uint16", "UInt16");
    if (domain.same(domainUInt32)) return new NumericSpelling("uint32", "UInt32");
    if (domain.same(domainUInt64)) return new NumericSpelling("uint64", "UInt64");
    if (domain.same(domainUInt128)) return new NumericSpelling("uint128", "UInt128");
    if (domain.same(domainFloat16)) return new NumericSpelling("float16", "Float16");
    if (domain.same(domainBFloat16)) return new NumericSpelling("bfloat16", "BFloat16");
    if (domain.same(domainFloat32)) return new NumericSpelling("float32", "Float32");
    if (domain.same(domainFloat64)) return new NumericSpelling("float64", "Float64");
    throw new Error("Expected a numeric type");
}

// The types that the language has beside numbers, texts and functions.
export class Library implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
    same(other: Library): boolean { return this.position === other.position; }
    name(): TypeKind { return libraryInfo(this).name; }
    arity(): uint32 { return libraryInfo(this).arity; }
    constructible(): boolean { return libraryInfo(this).constructible; }
}

// An array and a list have no names of their own. Only the brackets of a type write them.
export const libraryArray = new Library(14);
export const libraryList = new Library(15);
// A part of an array or a list. No value has this type, only a loan does.
export const librarySlice = new Library(16);
export const libraryIndex = new Library(17);
export const libraryShared = new Library(18);
export const libraryWeak = new Library(19);
export const libraryAtomic = new Library(20);
export const libraryMutex = new Library(21);
export const libraryGuard = new Library(22);
export const libraryTask = new Library(23);
export const librarySequence = new Library(24);
export const libraryAsyncSequence = new Library(25);
export const libraryError = new Library(26);
export const libraryMap = new Library(27);
export const librarySet = new Library(28);
// A place in a text.
export const libraryPosition = new Library(29);
export const libraryRegExp = new Library(30);
// What a pattern has found in a text.
export const libraryMatch = new Library(31);
// A value of a library whose type the library does not say.
export const libraryUnknown = new Library(32);
export const libraryBlock = new Library(33);
export const libraryUnsafeCell = new Library(34);
export const libraryWord = new Library(35);

// Carrier operations have one declaration each, shared by aliases and re-exports.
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

    same(other: Primitive): boolean { return this.name === other.name; }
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
export const standardTypes: uint32 = 36;

export function libraryAt(position: uint32): Library {
    if (position < numericTypes || position >= standardTypes) throw new Error("Expected a library type");
    return new Library(position);
}

class LibraryInfo implements ImplicitlyCopyable {
    readonly name: TypeKind;
    readonly constructible: boolean;
    readonly arity: uint32;
    constructor(name: TypeKind, constructible: boolean, arity: uint32) {
        this.name = name;
        this.constructible = constructible;
        this.arity = arity;
    }
}

function libraryInfo(family: Library): LibraryInfo {
    if (family.same(libraryArray)) return new LibraryInfo("Array", true, 2);
    if (family.same(libraryList)) return new LibraryInfo("List", true, 1);
    if (family.same(librarySlice)) return new LibraryInfo("Slice", false, 1);
    if (family.same(libraryIndex)) return new LibraryInfo("Index", true, 1);
    if (family.same(libraryShared)) return new LibraryInfo("Shared", true, 1);
    if (family.same(libraryWeak)) return new LibraryInfo("Weak", false, 1);
    if (family.same(libraryAtomic)) return new LibraryInfo("Atomic", true, 1);
    if (family.same(libraryMutex)) return new LibraryInfo("Mutex", true, 1);
    if (family.same(libraryGuard)) return new LibraryInfo("Guard", false, 1);
    if (family.same(libraryTask)) return new LibraryInfo("Task", false, 1);
    if (family.same(librarySequence)) return new LibraryInfo("Sequence", false, 1);
    if (family.same(libraryAsyncSequence)) return new LibraryInfo("AsyncSequence", false, 1);
    if (family.same(libraryError)) return new LibraryInfo("Error", true, 0);
    if (family.same(libraryMap)) return new LibraryInfo("Map", true, 2);
    if (family.same(librarySet)) return new LibraryInfo("Set", true, 1);
    if (family.same(libraryPosition)) return new LibraryInfo("Position", false, 0);
    if (family.same(libraryRegExp)) return new LibraryInfo("RegExp", true, 0);
    if (family.same(libraryMatch)) return new LibraryInfo("Match", false, 0);
    if (family.same(libraryUnknown)) return new LibraryInfo("Unknown", false, 0);
    if (family.same(libraryBlock)) return new LibraryInfo("Block", false, 1);
    if (family.same(libraryUnsafeCell)) return new LibraryInfo("UnsafeCell", false, 1);
    if (family.same(libraryWord)) return new LibraryInfo("Word", false, 1);
    throw new Error("Expected a library type");
}

// A storage property independent of copying, sending and sharing.
export class PlainCapability implements ImplicitlyCopyable {
    readonly name: string;
    constructor(name: string) { this.name = name; }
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

    constructor(name: TransferName) { this.name = name; }

    same(other: TransferCapability): boolean { return this.name === other.name; }
    implicit(): boolean { return this.same(implicitlyCopyable); }
}

export const copyable = new TransferCapability("Clone");
export const implicitlyCopyable = new TransferCapability("Copy");
