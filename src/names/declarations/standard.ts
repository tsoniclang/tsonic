import type { NumericKind, TypeKind, ThreadCapability as ThreadName, TransferCapability as TransferName } from "../../platform/vocabulary.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

export class NumericDomain implements ImplicitlyCopyable {
    readonly name: string;
    readonly label: NumericKind;

    constructor(name: string, label: NumericKind) {
        this.name = name;
        this.label = label;
    }

    same(other: NumericDomain): boolean { return this.label === other.label; }
}

export const domainInt8 = new NumericDomain("int8", "Int8");
export const domainInt16 = new NumericDomain("int16", "Int16");
export const domainInt32 = new NumericDomain("int32", "Int32");
export const domainInt64 = new NumericDomain("int64", "Int64");
export const domainUInt8 = new NumericDomain("uint8", "UInt8");
export const domainUInt16 = new NumericDomain("uint16", "UInt16");
export const domainUInt32 = new NumericDomain("uint32", "UInt32");
export const domainUInt64 = new NumericDomain("uint64", "UInt64");
export const domainFloat16 = new NumericDomain("float16", "Float16");
export const domainBFloat16 = new NumericDomain("bfloat16", "BFloat16");
export const domainFloat32 = new NumericDomain("float32", "Float32");
export const domainFloat64 = new NumericDomain("float64", "Float64");

// The types that the language has beside numbers, texts and functions.
export class Library implements ImplicitlyCopyable {
    readonly name: TypeKind;
    readonly constructible: boolean;
    readonly arity: uint32;

    constructor(name: TypeKind, constructible: boolean, arity: uint32) {
        this.name = name;
        this.constructible = constructible;
        this.arity = arity;
    }

    same(other: Library): boolean { return this.name === other.name; }
}

// An array and a list have no names of their own. Only the brackets of a type write them.
export const libraryArray = new Library("Array", true, 2);
export const libraryList = new Library("List", true, 1);
// A part of an array or a list. No value has this type, only a loan does.
export const librarySlice = new Library("Slice", false, 1);
export const libraryIndex = new Library("Index", true, 1);
export const libraryShared = new Library("Shared", true, 1);
export const libraryWeak = new Library("Weak", false, 1);
export const libraryAtomic = new Library("Atomic", true, 1);
export const libraryMutex = new Library("Mutex", true, 1);
export const libraryGuard = new Library("Guard", false, 1);
export const libraryTask = new Library("Task", false, 1);
export const librarySequence = new Library("Sequence", false, 1);
export const libraryAsyncSequence = new Library("AsyncSequence", false, 1);
export const libraryError = new Library("Error", true, 0);
export const libraryMap = new Library("Map", true, 2);
export const librarySet = new Library("Set", true, 1);
// A place in a text.
export const libraryPosition = new Library("Position", false, 0);
export const libraryRegExp = new Library("RegExp", true, 0);
// What a pattern has found in a text.
export const libraryMatch = new Library("Match", false, 0);
// A value of a library whose type the library does not say.
export const libraryUnknown = new Library("Unknown", false, 0);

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

export const sendable = new ThreadCapability("Sendable", true);
export const shareable = new ThreadCapability("Shareable", false);

export class TransferCapability implements ImplicitlyCopyable {
    readonly name: TransferName;

    constructor(name: TransferName) { this.name = name; }

    same(other: TransferCapability): boolean { return this.name === other.name; }
    moveOnly(): boolean { return this.same(movable); }
    implicit(): boolean { return this.same(implicitlyCopyable); }
}

export const movable = new TransferCapability("Movable");
export const copyable = new TransferCapability("Copyable");
export const implicitlyCopyable = new TransferCapability("ImplicitlyCopyable");
