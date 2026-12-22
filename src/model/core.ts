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

export type DefaultNumericKind = "Int32" | "Float64";
export type NumericKind = DefaultNumericKind | "Int8" | "Int16" | "Int64" | "UInt8" | "UInt16" | "UInt32" | "UInt64" | "Float32";

export class ConversionRule implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 4) throw new Error("Unknown conversion rule");
        this.code = code;
    }

    same(other: ConversionRule): boolean { return this.code === other.code; }
}

export const convertPreserve = new ConversionRule(0);
export const convertIntegerModulo = new ConversionRule(1);
export const convertRoundInteger = new ConversionRule(2);
export const convertTruncateOrFault = new ConversionRule(3);
export const convertRoundFloat = new ConversionRule(4);

export type AtomKind = NumericKind | "Boolean" | "String" | "Never" | "Absence";
export type NonVoidKind = AtomKind | LibraryKind | "Callable" | "Union" | "Variable" | "Nominal" | "Interface"
    | "StaticValue" | "Self" | "TypeConstructor" | "Application" | "Wildcard";

export function floating(kind: NumericKind): boolean {
    return kind === "Float32" || kind === "Float64";
}

export function conversionRule(source: NumericKind, destination: NumericKind): ConversionRule {
    if (source === destination) return convertPreserve;
    if (floating(source)) return floating(destination) ? convertRoundFloat : convertTruncateOrFault;
    return floating(destination) ? convertRoundInteger : convertIntegerModulo;
}

export class ThreadCapability implements ImplicitlyCopyable {
    readonly send: boolean;

    constructor(send: boolean) { this.send = send; }
}

export const sendable = new ThreadCapability(true);
export const shareable = new ThreadCapability(false);

export class TransferCapability implements ImplicitlyCopyable {
    readonly level: uint32;

    constructor(level: uint32) {
        if (level > 2) throw new Error("Unknown transfer capability");
        this.level = level;
    }

    moveOnly(): boolean { return this.level === 0; }
    implicit(): boolean { return this.level === 2; }
    name(): string { return this.implicit() ? "ImplicitlyCopyable" : this.moveOnly() ? "Movable" : "Copyable"; }
}

export const movable = new TransferCapability(0);
export const copyable = new TransferCapability(1);
export const implicitlyCopyable = new TransferCapability(2);

export class CopyRequirement implements ImplicitlyCopyable {
    readonly grant: TransferCapability;

    constructor(grant: TransferCapability) {
        if (grant.moveOnly()) throw new Error("Expected copy capability");
        this.grant = grant;
    }
}

export const explicitCopy = new CopyRequirement(copyable);
export const implicitCopy = new CopyRequirement(implicitlyCopyable);

export function grantsTransfer(offered: TransferCapability | null, required: TransferCapability): boolean {
    return offered !== null && offered.level >= required.level;
}

export class CoreId implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) { this.position = position; }
    same(other: CoreId): boolean { return this.position === other.position; }
}

export class CoreDeclaration implements ImplicitlyCopyable {
    readonly id: CoreId;
    readonly name: string;
    private readonly role: uint32;
    private readonly numeric: NumericKind | null;
    private readonly storage: ResourceKind | CollectionKind | null;
    private readonly bound: TransferCapability | null;

    private constructor(position: uint32, name: string, role: uint32, numeric: NumericKind | null,
        storage: ResourceKind | CollectionKind | null, bound: TransferCapability | null) {
        this.id = new CoreId(position);
        this.name = name;
        this.role = role;
        this.numeric = numeric;
        this.storage = storage;
        this.bound = bound;
    }

    static scalar(position: uint32, name: string, domain: NumericKind): CoreDeclaration {
        return new CoreDeclaration(position, name, 0, domain, null, null);
    }

    static collection(position: uint32, name: CollectionKind): CoreDeclaration {
        return new CoreDeclaration(position, name, 1, null, name, null);
    }

    static resource(position: uint32, name: ResourceKind): CoreDeclaration {
        return new CoreDeclaration(position, name, 2, null, name, null);
    }

    static transfer(position: uint32, capability: TransferCapability): CoreDeclaration {
        return new CoreDeclaration(position, capability.name(), 3, null, null, capability);
    }

    static thread(position: uint32, capability: ThreadCapability): CoreDeclaration {
        return capability.send ? new CoreDeclaration(position, "Sendable", 19, null, null, null)
            : new CoreDeclaration(position, "Shareable", 20, null, null, null);
    }

    isScalar(): boolean { return this.numeric !== null; }
    isCollection(): boolean { return this.role === 1; }
    isResource(): boolean { return this.role === 2; }
    isCapability(): boolean { return this.bound !== null || this.threadRequirement() !== null; }

    domain(): NumericKind {
        if (this.numeric === null) throw new Error("Not a scalar");
        return this.numeric;
    }

    library(): ResourceKind | CollectionKind {
        if (this.storage === null) throw new Error("Not a library type");
        return this.storage;
    }

    resourceKind(): ResourceKind {
        const kind = this.library();
        if (kind === "Fin" || kind === "FixedArray") throw new Error("Not a resource");
        return kind;
    }

    arity(): uint32 { return libraryArity(this.library()); }

    transferRequirement(): TransferCapability | null { return this.bound; }

    threadRequirement(): ThreadCapability | null {
        return this.role === 19 ? sendable : this.role === 20 ? shareable : null;
    }

    static comptimeOperation(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "comptime", 4, null, null, null);
    }
    isComptimeOperation(): boolean { return this.role === 4; }

    static overflowScope(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "checked", 5, null, null, null);
    }
    isOverflowScope(): boolean { return this.role === 5; }

    static mutableAccess(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "mut", 6, null, null, null);
    }
    isMutableAccess(): boolean { return this.role === 6; }

    static originContract(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "origins", 7, null, null, null);
    }
    isOriginContract(): boolean { return this.role === 7; }

    static borrowAccess(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "borrow", 8, null, null, null);
    }
    isBorrowAccess(): boolean { return this.role === 8; }

    static ownedAccess(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "owned", 9, null, null, null);
    }
    isOwnedAccess(): boolean { return this.role === 9; }

    static operatorTable(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "operators", 10, null, null, null);
    }
    isOperatorTable(): boolean { return this.role === 10; }

    static constructorBound(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "typefn", 11, null, null, null);
    }
    isConstructorBound(): boolean { return this.role === 11; }

    static patternOperation(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "is", 12, null, null, null);
    }
    isPatternOperation(): boolean { return this.role === 12; }

    static unsafeOperation(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "unsafe", 13, null, null, null);
    }
    isUnsafeOperation(): boolean { return this.role === 13; }

    static moveOperation(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "move", 14, null, null, null);
    }
    isMoveOperation(): boolean { return this.role === 14; }

    static copyOperation(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "copy", 15, null, null, null);
    }
    isCopyOperation(): boolean { return this.role === 15; }

    static referenceDecorator(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "reference", 16, null, null, null);
    }
    isReferenceDecorator(): boolean { return this.role === 16; }

    static dropDecorator(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "drop", 17, null, null, null);
    }
    isDropDecorator(): boolean { return this.role === 17; }

    static finishDecorator(position: uint32): CoreDeclaration {
        return new CoreDeclaration(position, "finish", 18, null, null, null);
    }
    isFinishDecorator(): boolean { return this.role === 18; }
}

export function definingModule(binding: CoreDeclaration): StandardModule {
    if (binding.isResource()) return resourcesModule;
    return binding.isCollection() ? collectionsModule : coreModule;
}

export function typeRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) return null;
    return binding.isResource() || binding.isCollection() || binding.isComptimeOperation()
        || binding.isConstructorBound() || binding.isScalar() || binding.isMutableAccess()
        || binding.isOwnedAccess() || binding.isBorrowAccess() || binding.isOriginContract()
        || binding.isCapability() ? binding : null;
}

export function valueRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) return null;
    if (binding.isResource() && (binding.name === "Task" || binding.name === "Sequence" || binding.name === "Weak")) return null;
    return binding.isConstructorBound() || binding.isMutableAccess() || binding.isOwnedAccess()
        || binding.isBorrowAccess() || binding.isOriginContract() || binding.isCapability() ? null : binding;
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
        next = this.declare(CoreDeclaration.scalar(next, "int8", "Int8"));
        next = this.declare(CoreDeclaration.scalar(next, "int16", "Int16"));
        next = this.declare(CoreDeclaration.scalar(next, "int32", "Int32"));
        next = this.declare(CoreDeclaration.scalar(next, "int64", "Int64"));
        next = this.declare(CoreDeclaration.scalar(next, "uint8", "UInt8"));
        next = this.declare(CoreDeclaration.scalar(next, "uint16", "UInt16"));
        next = this.declare(CoreDeclaration.scalar(next, "uint32", "UInt32"));
        next = this.declare(CoreDeclaration.scalar(next, "uint64", "UInt64"));
        next = this.declare(CoreDeclaration.scalar(next, "float32", "Float32"));
        next = this.declare(CoreDeclaration.scalar(next, "float64", "Float64"));
        next = this.declare(CoreDeclaration.overflowScope(next));
        next = this.declare(CoreDeclaration.referenceDecorator(next));
        next = this.declare(CoreDeclaration.dropDecorator(next));
        next = this.declare(CoreDeclaration.finishDecorator(next));
        next = this.declare(CoreDeclaration.mutableAccess(next));
        next = this.declare(CoreDeclaration.transfer(next, movable));
        next = this.declare(CoreDeclaration.transfer(next, copyable));
        next = this.declare(CoreDeclaration.transfer(next, implicitlyCopyable));
        next = this.declare(CoreDeclaration.copyOperation(next));
        next = this.declare(CoreDeclaration.patternOperation(next));
        next = this.declare(CoreDeclaration.constructorBound(next));
        next = this.declare(CoreDeclaration.operatorTable(next));
        next = this.declare(CoreDeclaration.comptimeOperation(next));
        next = this.declare(CoreDeclaration.moveOperation(next));
        next = this.declare(CoreDeclaration.collection(next, "FixedArray"));
        next = this.declare(CoreDeclaration.collection(next, "Fin"));
        next = this.declare(CoreDeclaration.ownedAccess(next));
        next = this.declare(CoreDeclaration.borrowAccess(next));
        next = this.declare(CoreDeclaration.originContract(next));
        next = this.declare(CoreDeclaration.unsafeOperation(next));
        next = this.declare(CoreDeclaration.resource(next, "Shared"));
        next = this.declare(CoreDeclaration.resource(next, "Weak"));
        next = this.declare(CoreDeclaration.resource(next, "Mutex"));
        next = this.declare(CoreDeclaration.resource(next, "Atomic"));
        next = this.declare(CoreDeclaration.resource(next, "Task"));
        next = this.declare(CoreDeclaration.resource(next, "Sequence"));
        next = this.declare(CoreDeclaration.resource(next, "Error"));
        next = this.declare(CoreDeclaration.thread(next, sendable));
        this.declare(CoreDeclaration.thread(next, shareable));
    }

    private declare(this: mut<CoreCatalog>, value: CoreDeclaration): uint32 {
        const slot = this.names.intern(value.name);
        if (slot === null || slot !== rowCount(this.declarations) || slot !== value.id.position) throw new Error("Duplicate core declaration");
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
