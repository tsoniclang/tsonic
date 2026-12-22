import type { NumericKind, TypeKind, ThreadCapability as ThreadName, TransferCapability as TransferName } from "../platform/vocabulary.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

class StandardModule implements ImplicitlyCopyable {
    readonly specifier: string;

    constructor(specifier: string) { this.specifier = specifier; }
    same(other: StandardModule): boolean { return this.specifier === other.specifier; }
}

export type { StandardModule };

export const coreModule = new StandardModule("tsonic/core");
export const collectionsModule = new StandardModule("tsonic/collections");
export const resourcesModule = new StandardModule("tsonic/resources");

export function standardModule(specifier: string): StandardModule | null {
    if (specifier === coreModule.specifier) return coreModule;
    if (specifier === collectionsModule.specifier) return collectionsModule;
    if (specifier === resourcesModule.specifier) return resourcesModule;
    return null;
}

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
export const domainFloat32 = new NumericDomain("float32", "Float32");
export const domainFloat64 = new NumericDomain("float64", "Float64");

export class Library implements ImplicitlyCopyable {
    readonly name: TypeKind;
    readonly module: StandardModule;
    readonly constructible: boolean;
    readonly arity: uint32;

    constructor(name: TypeKind, module: StandardModule, constructible: boolean, arity: uint32) {
        this.name = name;
        this.module = module;
        this.constructible = constructible;
        this.arity = arity;
    }

    same(other: Library): boolean { return this.name === other.name; }
}

export const libraryFixedArray = new Library("FixedArray", collectionsModule, true, 2);
export const libraryFin = new Library("Fin", collectionsModule, true, 1);
export const libraryShared = new Library("Shared", resourcesModule, true, 1);
export const libraryWeak = new Library("Weak", resourcesModule, false, 1);
export const libraryAtomic = new Library("Atomic", resourcesModule, true, 1);
export const libraryMutex = new Library("Mutex", resourcesModule, true, 1);
export const libraryGuard = new Library("Guard", resourcesModule, false, 1);
export const libraryTask = new Library("Task", resourcesModule, false, 1);
export const librarySequence = new Library("Sequence", resourcesModule, false, 1);
export const libraryError = new Library("Error", resourcesModule, true, 0);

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
