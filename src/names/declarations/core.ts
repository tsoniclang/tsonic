import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { domainInt8, domainInt16, domainInt32, domainInt64, domainUInt8, domainUInt16, domainUInt32,
    domainUInt64, domainFloat16, domainBFloat16, domainFloat32, domainFloat64, libraryIndex, librarySlice, libraryShared, libraryWeak,
    libraryAtomic, libraryMutex, libraryTask, librarySequence, libraryAsyncSequence,
    libraryError, libraryPosition, libraryRegExp, libraryMatch, libraryUnknown, libraryMap, librarySet, NumericDomain, Library,
    ThreadCapability, TransferCapability, PlainCapability, plainStorage, sendable, shareable, movable, copyable, implicitlyCopyable } from "./standard.js";

class Operation implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: Operation): boolean { return this.name === other.name; }
}

const directive = new Operation("attr");
class CoreMarker implements ImplicitlyCopyable {
    readonly name: string;
    readonly index: uint32;

    constructor(name: string, index: uint32) {
        this.name = name;
        this.index = index;
    }

    same(other: CoreMarker): boolean { return this.index === other.index; }
}

export type { CoreMarker };
export const attrInline = new CoreMarker("inline", 0);
export const attrAlign = new CoreMarker("align", 1);
export const attrCname = new CoreMarker("cname", 2);
export const attrDeprecated = new CoreMarker("deprecated", 3);

const comptimeOperation = new Operation("comptime");
const codeOperation = new Operation("code");
const overflowScope = new Operation("checked");
const operatorTable = new Operation("operators");
const patternOperation = new Operation("is");
const shapeOperation = new Operation("has");
const unsafeOperation = new Operation("unsafe");
const moveOperation = new Operation("move");
const copyOperation = new Operation("copy");
const replaceOperation = new Operation("replace");
// The name of a type of the syntax. As a value it has only members, such as `string.fromCode`.
const textMembers = new Operation("string");
const character = new Operation("char");

class Qualifier implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: Qualifier): boolean { return this.name === other.name; }
}

const mutableAccess = new Qualifier("mut");
const originContract = new Qualifier("origins");
const borrowAccess = new Qualifier("borrow");
const ownedAccess = new Qualifier("owned");
const quotedAccess = new Qualifier("ast");
const constructorBound = new Qualifier("typefn");

class Decoration implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: Decoration): boolean { return this.name === other.name; }
}

const referenceDecorator = new Decoration("reference");
const dropDecorator = new Decoration("drop");
const finishDecorator = new Decoration("finish");

type Meaning = NumericDomain | Library | TransferCapability | PlainCapability | ThreadCapability | Operation | Qualifier | Decoration | CoreMarker;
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

    isCharacter(): boolean { return this.operation(character); }
    isScalar(): boolean { return is<NumericDomain>(this.meaning); }
    isLibrary(): boolean { return is<Library>(this.meaning); }
    isIndex(): boolean { return this.denotes(libraryIndex); }
    isPlain(): boolean { return is<PlainCapability>(this.meaning); }
    isCapability(): boolean { return this.isPlain() || is<TransferCapability>(this.meaning) || is<ThreadCapability>(this.meaning); }

    arity(): uint32 {
        const meaning = this.meaning;
        if (!is<Library>(meaning)) throw new Error("Expected library declaration");
        return meaning.arity();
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

    isDirective(): boolean { return this.operation(directive); }

    marker(): CoreMarker | null {
        const meaning = this.meaning;
        return is<CoreMarker>(meaning) ? meaning : null;
    }

    isComptimeOperation(): boolean { return this.operation(comptimeOperation); }
    // `code`, which makes a function from a text.
    isCodeOperation(): boolean { return this.operation(codeOperation); }
    isOverflowScope(): boolean { return this.operation(overflowScope); }
    isOperatorTable(): boolean { return this.operation(operatorTable); }
    isPatternOperation(): boolean { return this.operation(patternOperation) || this.isShapeOperation(); }
    isShapeOperation(): boolean { return this.operation(shapeOperation); }
    isUnsafeOperation(): boolean { return this.operation(unsafeOperation); }
    isMoveOperation(): boolean { return this.operation(moveOperation); }
    isCopyOperation(): boolean { return this.operation(copyOperation); }
    isReplaceOperation(): boolean { return this.operation(replaceOperation); }
    // Whether a member can stand after the name.
    hasMembers(): boolean { return this.isScalar() || this.operation(textMembers) || this.denotes(libraryUnknown); }

    private qualifier(expected: Qualifier): boolean {
        const meaning = this.meaning;
        return is<Qualifier>(meaning) && meaning.same(expected);
    }

    isMutableAccess(): boolean { return this.qualifier(mutableAccess); }
    isOriginContract(): boolean { return this.qualifier(originContract); }
    isBorrowAccess(): boolean { return this.qualifier(borrowAccess); }
    isOwnedAccess(): boolean { return this.qualifier(ownedAccess); }
    isQuotedAccess(): boolean { return this.qualifier(quotedAccess); }
    isConstructorBound(): boolean { return this.qualifier(constructorBound); }

    private decoration(expected: Decoration): boolean {
        const meaning = this.meaning;
        return is<Decoration>(meaning) && meaning.same(expected);
    }

    isReferenceDecorator(): boolean { return this.decoration(referenceDecorator); }
    isDropDecorator(): boolean { return this.decoration(dropDecorator); }
    isFinishDecorator(): boolean { return this.decoration(finishDecorator); }
}

export function typeRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) return null;
    const meaning = binding.meaning;
    if (is<Decoration | CoreMarker>(meaning)) return null;
    if (is<Operation>(meaning) && !binding.isCharacter() && !meaning.same(comptimeOperation)) return null;
    return binding;
}

export function valueRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) return null;
    const meaning = binding.meaning;
    if (is<Library>(meaning)) return meaning.constructible() || binding.hasMembers() ? binding : null;
    return is<Qualifier>(meaning) || binding.isCapability() ? null : binding;
}

function spelling(meaning: Meaning): string {
    if (is<NumericDomain>(meaning)) return meaning.name();
    if (is<Library>(meaning)) return meaning.name();
    if (is<Operation>(meaning)) return meaning.name;
    if (is<CoreMarker>(meaning)) return meaning.name;
    if (is<Qualifier>(meaning)) return meaning.name;
    if (is<Decoration>(meaning)) return meaning.name;
    if (is<TransferCapability>(meaning)) return meaning.name;
    if (is<PlainCapability>(meaning)) return meaning.name;
    return meaning.name;
}

// An accepted spelling in source. It has no declaration of its own.
export const taskAlias = "Promise";

// The names of the language. A lookup comes here after everything that the program declares and imports.
export class CoreCatalog {
    private names: TextIndex;
    private declarations: Arena<CoreDeclaration>;

    constructor() {
        this.names = new TextIndex(0xffff_ffff);
        this.declarations = new Arena<CoreDeclaration>();
        this.declare(domainInt8);
        this.declare(domainInt16);
        this.declare(domainInt32);
        this.declare(domainInt64);
        this.declare(domainUInt8);
        this.declare(domainUInt16);
        this.declare(domainUInt32);
        this.declare(domainUInt64);
        this.declare(domainFloat16);
        this.declare(domainBFloat16);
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
        this.declare(plainStorage);
        this.declare(copyOperation);
        this.declare(patternOperation);
        this.declare(shapeOperation);
        this.declare(constructorBound);
        this.declare(operatorTable);
        this.declare(comptimeOperation);
        this.declare(codeOperation);
        this.declare(moveOperation);
        this.declare(replaceOperation);
        this.declare(libraryIndex);
        this.declare(librarySlice);
        this.declare(ownedAccess);
        this.declare(quotedAccess);
        this.declare(borrowAccess);
        this.declare(originContract);
        this.declare(unsafeOperation);
        this.declare(libraryShared);
        this.declare(libraryWeak);
        this.declare(libraryMutex);
        this.declare(libraryAtomic);
        this.declare(libraryTask);
        this.declare(librarySequence);
        this.declare(libraryAsyncSequence);
        this.declare(libraryError);
        this.declare(libraryPosition);
        this.declare(libraryRegExp);
        this.declare(libraryUnknown);
        this.declare(libraryMatch);
        this.declare(libraryMap);
        this.declare(librarySet);
        this.declare(textMembers);
        this.declare(character);
        this.declare(sendable);
        this.declare(shareable);
        this.markers();
    }

    private markers(this: mut<CoreCatalog>): void {
        this.declare(directive);
        this.declare(attrInline);
        this.declare(attrAlign);
        this.declare(attrCname);
        this.declare(attrDeprecated);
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

    lookup(name: string): CoreDeclaration | null {
        const slot = this.names.lookup(name === taskAlias ? libraryTask.name() : name);
        return slot === null ? null : this.at(slot);
    }
}
