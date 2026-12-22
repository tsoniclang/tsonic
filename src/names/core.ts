import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { TextIndex } from "../base/text-index.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { domainInt8, domainInt16, domainInt32, domainInt64, domainUInt8, domainUInt16, domainUInt32,
    domainUInt64, domainFloat32, domainFloat64, libraryFixedArray, libraryFin, libraryShared, libraryWeak,
    libraryAtomic, libraryMutex, libraryTask, librarySequence, libraryError, NumericDomain, Library,
    ThreadCapability, TransferCapability, sendable, shareable, movable, copyable, implicitlyCopyable,
    collectionsModule, coreModule, resourcesModule, type StandardModule } from "./standard.js";

class Operation implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: Operation): boolean { return this.name === other.name; }
}

const comptimeOperation = new Operation("comptime");
const overflowScope = new Operation("checked");
const operatorTable = new Operation("operators");
const patternOperation = new Operation("is");
const unsafeOperation = new Operation("unsafe");
const moveOperation = new Operation("move");
const copyOperation = new Operation("copy");

class Qualifier implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: Qualifier): boolean { return this.name === other.name; }
}

const mutableAccess = new Qualifier("mut");
const originContract = new Qualifier("origins");
const borrowAccess = new Qualifier("borrow");
const ownedAccess = new Qualifier("owned");
const constructorBound = new Qualifier("typefn");

class Decoration implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: Decoration): boolean { return this.name === other.name; }
}

const referenceDecorator = new Decoration("reference");
const dropDecorator = new Decoration("drop");
const finishDecorator = new Decoration("finish");

type Meaning = NumericDomain | Library | TransferCapability | ThreadCapability | Operation | Qualifier | Decoration;
export type CoreId = Id<CoreDeclaration>;

export class CoreDeclaration implements ImplicitlyCopyable {
    readonly id: CoreId;
    readonly name: string;
    readonly meaning: Meaning;

    constructor(id: CoreId, name: string, meaning: Meaning) {
        this.id = id;
        this.name = name;
        this.meaning = meaning;
    }

    isScalar(): boolean { return is<NumericDomain>(this.meaning); }
    isCollection(): boolean { return this.inLibrary(collectionsModule); }
    isResource(): boolean { return this.inLibrary(resourcesModule); }
    isCapability(): boolean { return is<TransferCapability>(this.meaning) || is<ThreadCapability>(this.meaning); }

    private inLibrary(module: StandardModule): boolean {
        const meaning = this.meaning;
        return is<Library>(meaning) && meaning.module.same(module);
    }

    arity(): uint32 {
        const meaning = this.meaning;
        if (!is<Library>(meaning)) throw new Error("Expected library declaration");
        return meaning.arity;
    }

    denotes(library: Library): boolean {
        const meaning = this.meaning;
        return is<Library>(meaning) && meaning.same(library);
    }

    transferRequirement(): TransferCapability | null {
        const meaning = this.meaning;
        return is<TransferCapability>(meaning) ? meaning : null;
    }

    threadRequirement(): ThreadCapability | null {
        const meaning = this.meaning;
        return is<ThreadCapability>(meaning) ? meaning : null;
    }

    private operation(expected: Operation): boolean {
        const meaning = this.meaning;
        return is<Operation>(meaning) && meaning.same(expected);
    }

    isComptimeOperation(): boolean { return this.operation(comptimeOperation); }
    isOverflowScope(): boolean { return this.operation(overflowScope); }
    isOperatorTable(): boolean { return this.operation(operatorTable); }
    isPatternOperation(): boolean { return this.operation(patternOperation); }
    isUnsafeOperation(): boolean { return this.operation(unsafeOperation); }
    isMoveOperation(): boolean { return this.operation(moveOperation); }
    isCopyOperation(): boolean { return this.operation(copyOperation); }

    private qualifier(expected: Qualifier): boolean {
        const meaning = this.meaning;
        return is<Qualifier>(meaning) && meaning.same(expected);
    }

    isMutableAccess(): boolean { return this.qualifier(mutableAccess); }
    isOriginContract(): boolean { return this.qualifier(originContract); }
    isBorrowAccess(): boolean { return this.qualifier(borrowAccess); }
    isOwnedAccess(): boolean { return this.qualifier(ownedAccess); }
    isConstructorBound(): boolean { return this.qualifier(constructorBound); }

    private decoration(expected: Decoration): boolean {
        const meaning = this.meaning;
        return is<Decoration>(meaning) && meaning.same(expected);
    }

    isReferenceDecorator(): boolean { return this.decoration(referenceDecorator); }
    isDropDecorator(): boolean { return this.decoration(dropDecorator); }
    isFinishDecorator(): boolean { return this.decoration(finishDecorator); }
}

export function definingModule(binding: CoreDeclaration): StandardModule {
    const meaning = binding.meaning;
    return is<Library>(meaning) ? meaning.module : coreModule;
}

export function typeRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) return null;
    const meaning = binding.meaning;
    if (is<Decoration>(meaning)) return null;
    if (is<Operation>(meaning) && !meaning.same(comptimeOperation)) return null;
    return binding;
}

export function valueRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) return null;
    const meaning = binding.meaning;
    if (is<Library>(meaning)) return meaning.constructible ? binding : null;
    return is<Qualifier>(meaning) || binding.isCapability() ? null : binding;
}

function spelling(meaning: Meaning): string {
    if (is<NumericDomain>(meaning)) return meaning.name;
    if (is<Library>(meaning)) return meaning.name;
    if (is<Operation>(meaning)) return meaning.name;
    if (is<Qualifier>(meaning)) return meaning.name;
    if (is<Decoration>(meaning)) return meaning.name;
    if (is<TransferCapability>(meaning)) return meaning.name;
    return meaning.name;
}

export class CoreCatalog {
    readonly prelude: boolean;
    private names: TextIndex;
    private declarations: Arena<CoreDeclaration>;

    constructor(prelude: boolean) {
        this.names = new TextIndex(0xffff_ffff);
        this.declarations = new Arena<CoreDeclaration>();
        this.prelude = prelude;
        this.declare(domainInt8);
        this.declare(domainInt16);
        this.declare(domainInt32);
        this.declare(domainInt64);
        this.declare(domainUInt8);
        this.declare(domainUInt16);
        this.declare(domainUInt32);
        this.declare(domainUInt64);
        this.declare(domainFloat32);
        this.declare(domainFloat64);
        this.declare(overflowScope);
        this.declare(referenceDecorator);
        this.declare(dropDecorator);
        this.declare(finishDecorator);
        this.declare(mutableAccess);
        this.declare(movable);
        this.declare(copyable);
        this.declare(implicitlyCopyable);
        this.declare(copyOperation);
        this.declare(patternOperation);
        this.declare(constructorBound);
        this.declare(operatorTable);
        this.declare(comptimeOperation);
        this.declare(moveOperation);
        this.declare(libraryFixedArray);
        this.declare(libraryFin);
        this.declare(ownedAccess);
        this.declare(borrowAccess);
        this.declare(originContract);
        this.declare(unsafeOperation);
        this.declare(libraryShared);
        this.declare(libraryWeak);
        this.declare(libraryMutex);
        this.declare(libraryAtomic);
        this.declare(libraryTask);
        this.declare(librarySequence);
        this.declare(libraryError);
        this.declare(sendable);
        this.declare(shareable);
    }

    private declare(this: mut<CoreCatalog>, meaning: Meaning): void {
        const name = spelling(meaning);
        const slot = this.names.intern(name);
        if (slot === null || slot !== this.declarations.count()) throw new Error("Duplicate core declaration");
        this.declarations.add(new CoreDeclaration(new Id<CoreDeclaration>(slot), name, meaning));
    }

    count(): uint32 { return this.declarations.count(); }

    at(position: uint32): CoreDeclaration {
        return this.declarations.at(new Id<CoreDeclaration>(position));
    }

    lookup(module: StandardModule, name: string): CoreDeclaration | null {
        const slot = this.names.lookup(name);
        if (slot === null) return null;
        const definition = this.at(slot);
        return definingModule(definition).same(module) ? definition : null;
    }
}
