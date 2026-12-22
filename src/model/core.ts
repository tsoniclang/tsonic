import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { TextIndex } from "../platform/text-index.js";

export function unreachable(_alternative: never): never {
    throw new Error("Unhandled alternative");
}

export class StandardModule implements ImplicitlyCopyable {
    private readonly code: uint32;

    private constructor(code: uint32) { this.code = code; }

    static core(): StandardModule { return new StandardModule(0); }
    static collections(): StandardModule { return new StandardModule(1); }
    static resources(): StandardModule { return new StandardModule(2); }

    same(other: StandardModule): boolean { return this.code === other.code; }
}

export const coreModule = StandardModule.core();
export const collectionsModule = StandardModule.collections();
export const resourcesModule = StandardModule.resources();

export function standardModule(specifier: string): StandardModule | null {
    if (specifier === "tsonic/core") return coreModule;
    if (specifier === "tsonic/resources") return resourcesModule;
    if (specifier === "tsonic/collections") return collectionsModule;
    return null;
}

export type CollectionKind = "FixedArray" | "Fin";

export type ResourceKind = "Shared" | "Weak" | "Atomic" | "Mutex" | "Error" | "Task" | "Sequence";
export type LibraryKind = CollectionKind | ResourceKind | "Guard";

export function libraryArity(kind: LibraryKind): uint32 {
    return kind === "FixedArray" ? 2 : kind === "Error" ? 0 : 1;
}

export class Resource implements ImplicitlyCopyable {
    readonly kind: "Resource";
    readonly name: ResourceKind;
    readonly position: uint32;

    constructor(position: uint32, name: ResourceKind) {
        this.kind = "Resource";
        this.name = name;
        this.position = position;
    }

    arity(): uint32 { return libraryArity(this.name); }
}

export class Collection implements ImplicitlyCopyable {
    readonly kind: "Collection";
    readonly name: CollectionKind;
    readonly position: uint32;

    constructor(position: uint32, name: CollectionKind) {
        this.kind = "Collection";
        this.name = name;
        this.position = position;
    }

    arity(): uint32 { return libraryArity(this.name); }
}

export type DefaultNumericKind = "Int32" | "Float64";
export type NumericKind = DefaultNumericKind | "Int8" | "Int16" | "Int64" | "UInt8" | "UInt16" | "UInt32" | "UInt64" | "Float32";

export type ConversionRule = "Preserve" | "IntegerModulo" | "RoundInteger" | "TruncateOrFault" | "RoundFloat";

export type AtomKind = NumericKind | "Boolean" | "String" | "Never" | "Absence";
export type NonVoidKind = AtomKind | LibraryKind | "Callable" | "Union" | "Variable" | "Nominal" | "Interface"
    | "StaticValue" | "Self" | "TypeConstructor" | "Application" | "Wildcard";

export function floating(kind: NumericKind): boolean {
    return kind === "Float32" || kind === "Float64";
}

export function conversionRule(source: NumericKind, destination: NumericKind): ConversionRule {
    if (source === destination) return "Preserve";
    if (floating(source)) return floating(destination) ? "RoundFloat" : "TruncateOrFault";
    return floating(destination) ? "RoundInteger" : "IntegerModulo";
}

export class Scalar implements ImplicitlyCopyable {
    readonly kind: "Scalar";
    readonly position: uint32;
    readonly name: string;
    readonly domain: NumericKind;

    constructor(position: uint32, name: string, domain: NumericKind) {
        this.kind = "Scalar";
        this.position = position;
        this.name = name;
        this.domain = domain;
    }
}

export class ComptimeOperation implements ImplicitlyCopyable {
    readonly kind: "ComptimeOperation";
    readonly name: "comptime";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "ComptimeOperation";
        this.name = "comptime";
        this.position = position;
    }
}

export class OverflowScope implements ImplicitlyCopyable {
    readonly kind: "OverflowScope";
    readonly name: "checked";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "OverflowScope";
        this.name = "checked";
        this.position = position;
    }
}

export type DecoratorKind = "ReferenceDecorator" | "DropDecorator" | "FinishDecorator";

export class CoreDecorator implements ImplicitlyCopyable {
    readonly kind: DecoratorKind;
    readonly name: "reference" | "drop" | "finish";
    readonly position: uint32;

    constructor(position: uint32, name: "reference" | "drop" | "finish") {
        this.position = position;
        this.name = name;
        this.kind = name === "reference" ? "ReferenceDecorator" : name === "drop" ? "DropDecorator" : "FinishDecorator";
    }
}

export class MutableAccess implements ImplicitlyCopyable {
    readonly kind: "MutableAccess";
    readonly name: "mut";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "MutableAccess";
        this.name = "mut";
        this.position = position;
    }
}

export class OriginContract implements ImplicitlyCopyable {
    readonly kind: "OriginContract";
    readonly name: "origins";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "OriginContract";
        this.name = "origins";
        this.position = position;
    }
}

export class BorrowAccess implements ImplicitlyCopyable {
    readonly kind: "BorrowAccess";
    readonly name: "borrow";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "BorrowAccess";
        this.name = "borrow";
        this.position = position;
    }
}

export class OwnedAccess implements ImplicitlyCopyable {
    readonly kind: "OwnedAccess";
    readonly name: "owned";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "OwnedAccess";
        this.name = "owned";
        this.position = position;
    }
}

export type ThreadCapability = "Sendable" | "Shareable";
export type CopyRequirement = "Copyable" | "ImplicitlyCopyable";
export type TransferCapability = "Movable" | CopyRequirement;

export function grantsTransfer(offered: TransferCapability | null, required: TransferCapability): boolean {
    return offered !== null && (required === "Movable" || offered === required || offered === "ImplicitlyCopyable");
}

export class Capability implements ImplicitlyCopyable {
    readonly kind: "Capability";
    readonly name: TransferCapability | ThreadCapability;
    readonly position: uint32;

    constructor(position: uint32, name: TransferCapability | ThreadCapability) {
        this.kind = "Capability";
        this.position = position;
        this.name = name;
    }
}

export class OperatorTable implements ImplicitlyCopyable {
    readonly kind: "OperatorTable";
    readonly name: "operators";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "OperatorTable";
        this.name = "operators";
        this.position = position;
    }
}

export class ConstructorBound implements ImplicitlyCopyable {
    readonly kind: "ConstructorBound";
    readonly name: "typefn";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "ConstructorBound";
        this.name = "typefn";
        this.position = position;
    }
}

export class PatternOperation implements ImplicitlyCopyable {
    readonly kind: "PatternOperation";
    readonly name: "is";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "PatternOperation";
        this.name = "is";
        this.position = position;
    }
}

export class UnsafeOperation implements ImplicitlyCopyable {
    readonly kind: "UnsafeOperation";
    readonly name: "unsafe";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "UnsafeOperation";
        this.name = "unsafe";
        this.position = position;
    }
}

export class MoveOperation implements ImplicitlyCopyable {
    readonly kind: "MoveOperation";
    readonly name: "move";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "MoveOperation";
        this.name = "move";
        this.position = position;
    }
}

export class CopyOperation implements ImplicitlyCopyable {
    readonly kind: "CopyOperation";
    readonly name: "copy";
    readonly position: uint32;

    constructor(position: uint32) {
        this.kind = "CopyOperation";
        this.name = "copy";
        this.position = position;
    }
}

export type CoreType = Resource | Collection | ComptimeOperation | ConstructorBound | Scalar | MutableAccess | OwnedAccess | BorrowAccess | OriginContract | Capability;
export type CoreDeclaration = CoreValue | CoreType;
export type CoreValue = Resource | Collection | ComptimeOperation | OperatorTable | PatternOperation | CopyOperation | MoveOperation | UnsafeOperation | Scalar | OverflowScope | CoreDecorator;

export function definingModule(binding: CoreDeclaration): StandardModule {
    if (binding.kind === "Resource") return resourcesModule;
    return binding.kind === "Collection" ? collectionsModule : coreModule;
}

export function typeRole(binding: CoreDeclaration | null): CoreType | null {
    if (binding === null) return null;
    return binding.kind === "Resource" || binding.kind === "Collection" || binding.kind === "ComptimeOperation" || binding.kind === "ConstructorBound" || binding.kind === "Scalar" || binding.kind === "MutableAccess" || binding.kind === "OwnedAccess" || binding.kind === "BorrowAccess" || binding.kind === "OriginContract" || binding.kind === "Capability" ? binding : null;
}

export function valueRole(binding: CoreDeclaration | null): CoreValue | null {
    if (binding !== null && binding.kind === "Resource" && (binding.name === "Task" || binding.name === "Sequence" || binding.name === "Weak")) return null;
    return binding !== null && (binding.kind === "ConstructorBound" || binding.kind === "MutableAccess"
               || binding.kind === "OwnedAccess" || binding.kind === "BorrowAccess"
               || binding.kind === "OriginContract" || binding.kind === "Capability") ? null : binding;
}

export class CoreCatalog {
    readonly prelude: boolean;
    private names: TextIndex;
    private declarations: List<CoreDeclaration>;

    constructor(prelude: boolean) {
        this.names = new TextIndex(0xffff_ffff);
        this.declarations = createList<CoreDeclaration>();
        this.prelude = prelude;
        let next: uint32 = 0;
        next = this.declare(new Scalar(next, "int8", "Int8"));
        next = this.declare(new Scalar(next, "int16", "Int16"));
        next = this.declare(new Scalar(next, "int32", "Int32"));
        next = this.declare(new Scalar(next, "int64", "Int64"));
        next = this.declare(new Scalar(next, "uint8", "UInt8"));
        next = this.declare(new Scalar(next, "uint16", "UInt16"));
        next = this.declare(new Scalar(next, "uint32", "UInt32"));
        next = this.declare(new Scalar(next, "uint64", "UInt64"));
        next = this.declare(new Scalar(next, "float32", "Float32"));
        next = this.declare(new Scalar(next, "float64", "Float64"));
        next = this.declare(new OverflowScope(next));
        next = this.declare(new CoreDecorator(next, "reference"));
        next = this.declare(new CoreDecorator(next, "drop"));
        next = this.declare(new CoreDecorator(next, "finish"));
        next = this.declare(new MutableAccess(next));
        next = this.declare(new Capability(next, "Movable"));
        next = this.declare(new Capability(next, "Copyable"));
        next = this.declare(new Capability(next, "ImplicitlyCopyable"));
        next = this.declare(new CopyOperation(next));
        next = this.declare(new PatternOperation(next));
        next = this.declare(new ConstructorBound(next));
        next = this.declare(new OperatorTable(next));
        next = this.declare(new ComptimeOperation(next));
        next = this.declare(new MoveOperation(next));
        next = this.declare(new Collection(next, "FixedArray"));
        next = this.declare(new Collection(next, "Fin"));
        next = this.declare(new OwnedAccess(next));
        next = this.declare(new BorrowAccess(next));
        next = this.declare(new OriginContract(next));
        next = this.declare(new UnsafeOperation(next));
        next = this.declare(new Resource(next, "Shared"));
        next = this.declare(new Resource(next, "Weak"));
        next = this.declare(new Resource(next, "Mutex"));
        next = this.declare(new Resource(next, "Atomic"));
        next = this.declare(new Resource(next, "Task"));
        next = this.declare(new Resource(next, "Sequence"));
        next = this.declare(new Resource(next, "Error"));
        next = this.declare(new Capability(next, "Sendable"));
        this.declare(new Capability(next, "Shareable"));
    }

    private declare(this: mut<CoreCatalog>, value: CoreDeclaration): uint32 {
        const slot = this.names.intern(value.name);
        if (slot !== rowCount(this.declarations) || slot !== value.position) throw new Error("Duplicate core declaration");
        appendRow(this.declarations, value);
        return rowCount(this.declarations);
    }

    count(): uint32 { return rowCount(this.declarations); }
    at(position: uint32): CoreDeclaration { return rowAt(this.declarations, position); }

    lookup(module: StandardModule, name: string): CoreDeclaration | null {
        const slot = this.names.lookup(name);
        if (slot === null) return null;
        const definition = this.at(slot);
        return definingModule(definition).same(module) ? definition : null;
    }
}
