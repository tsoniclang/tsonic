import type { NodeId } from "../../syntax/nodes/node.js";
import {
    NumericOperator,
    opAdd,
    opSubtract,
    opMultiply,
    opNegate,
    opPower,
    opDivide,
    opRemainder,
} from "../../syntax/tokens/operators.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import {
    domainInt8,
    domainInt16,
    domainInt32,
    domainInt64,
    domainInt128,
    domainUInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainUInt128,
    domainFloat16,
    domainBFloat16,
    domainFloat32,
    domainFloat64,
    librarySlice,
    Primitive,
    libraryBlock,
    libraryUnsafeCell,
    libraryWord,
    primAllocate,
    primCapacity,
    primPut,
    primRead,
    primEdit,
    primTake,
    primEnd,
    primTransfer,
    primSlide,
    primFree,
    primEnclose,
    primOpen,
    primExclusive,
    primAccess,
    primInspect,
    primInit,
    primLoad,
    primStore,
    primExchange,
    primCompareExchange,
    primFetchAdd,
    libraryTask,
    librarySequence,
    libraryAsyncSequence,
    libraryError,
    NumericDomain,
    Library,
    ThreadCapability,
    TransferCapability,
    PlainCapability,
    plainStorage,
    sendable,
    shareable,
    copyable,
    implicitlyCopyable,
} from "./standard.js";

export class WrappingOperator implements ImplicitlyCopyable {
    readonly name: string;
    readonly operator: NumericOperator;

    constructor(name: string, operator: NumericOperator) {
        this.name = name;
        this.operator = operator;
    }
}

class Operation implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: Operation): boolean {
        return this.name === other.name;
    }
}

const directive = new Operation("attr");
class CoreMarker implements ImplicitlyCopyable {
    readonly name: string;
    readonly index: uint32;

    constructor(name: string, index: uint32) {
        this.name = name;
        this.index = index;
    }

    same(other: CoreMarker): boolean {
        return this.index === other.index;
    }
}

export type { CoreMarker };
export const attrInline = new CoreMarker("inline", 0);
export const attrAlign = new CoreMarker("align", 1);
export const attrCname = new CoreMarker("cname", 2);
export const attrDeprecated = new CoreMarker("deprecated", 3);
export const attrNative = new CoreMarker("native", 4);
export const attrPacked = new CoreMarker("packed", 5);

const comptimeOperation = new Operation("comptime");
const codeOperation = new Operation("code");
const wrappingAdd = new WrappingOperator("wrappingAdd", opAdd);
const wrappingSubtract = new WrappingOperator("wrappingSubtract", opSubtract);
const wrappingMultiply = new WrappingOperator("wrappingMultiply", opMultiply);
const wrappingNegate = new WrappingOperator("wrappingNegate", opNegate);
const wrappingPower = new WrappingOperator("wrappingPower", opPower);
const operatorTable = new Operation("operators");
const patternOperation = new Operation("is");
const shapeOperation = new Operation("has");
const unsafeOperation = new Operation("unsafe");
const moveOperation = new Operation("move");
const cloneOperation = new Operation("clone");
const replaceOperation = new Operation("replace");
const character = new Operation("char");

class Qualifier implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: Qualifier): boolean {
        return this.name === other.name;
    }
}

const mutableAccess = new Qualifier("mut");
const originContract = new Qualifier("origins");
const borrowAccess = new Qualifier("borrow");
const ownedAccess = new Qualifier("owned");
const quotedAccess = new Qualifier("ast");
const constructorBound = new Qualifier("typefn");
const unsafeClaim = new Qualifier("Unsafe");
const typeIdentity = new Operation("typeid");
const nonNull = new Qualifier("NonNull");
const mustNotSuspend = new Qualifier("MustNotSuspend");
const threadAffinity = new Qualifier("ThreadBound");
const onceCallable = new Qualifier("once");

class Decoration implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: Decoration): boolean {
        return this.name === other.name;
    }
}

const referenceDecorator = new Decoration("reference");
const dropDecorator = new Decoration("drop");
const finishDecorator = new Decoration("finish");

type Meaning =
    | WrappingOperator
    | Primitive
    | NumericDomain
    | Library
    | TransferCapability
    | PlainCapability
    | ThreadCapability
    | Operation
    | NumericOperator
    | Qualifier
    | Decoration
    | CoreMarker;
export type CoreId = Id<CoreDeclaration>;

export class OperatorRequirement implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly operator: NumericOperator;

    constructor(site: NodeId, operator: NumericOperator) {
        this.site = site;
        this.operator = operator;
    }
}

export class CoreDeclaration implements ImplicitlyCopyable {
    readonly id: CoreId;
    readonly name: string;
    readonly meaning: Meaning;
    readonly home: string;

    constructor(id: CoreId, name: string, meaning: Meaning, home: string) {
        this.id = id;
        this.name = name;
        this.meaning = meaning;
        this.home = home;
    }

    isCharacter(): boolean {
        return this.operation(character);
    }
    isScalar(): boolean {
        return is<NumericDomain>(this.meaning);
    }
    isLibrary(): boolean {
        return is<Library>(this.meaning);
    }
    isPlain(): boolean {
        return is<PlainCapability>(this.meaning);
    }
    wrapping(): WrappingOperator | null {
        return is<WrappingOperator>(this.meaning) ? this.meaning : null;
    }

    operatorRequirement(): NumericOperator | null {
        return is<NumericOperator>(this.meaning) ? this.meaning : null;
    }

    isCapability(): boolean {
        return (
            this.isPlain() ||
            this.isNonNull() ||
            this.operatorRequirement() !== null ||
            is<TransferCapability>(this.meaning) ||
            is<ThreadCapability>(this.meaning)
        );
    }

    arity(): uint32 {
        const meaning = this.meaning;
        if (!is<Library>(meaning)) {
            throw new Error("Expected library declaration");
        }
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

    isDirective(): boolean {
        return this.operation(directive);
    }

    marker(): CoreMarker | null {
        const meaning = this.meaning;
        return is<CoreMarker>(meaning) ? meaning : null;
    }

    isComptimeOperation(): boolean {
        return this.operation(comptimeOperation);
    }
    // `code`, which makes a function from a text.
    isCodeOperation(): boolean {
        return this.operation(codeOperation);
    }
    isOperatorTable(): boolean {
        return this.operation(operatorTable);
    }
    isPatternOperation(): boolean {
        return this.operation(patternOperation) || this.isShapeOperation();
    }
    isShapeOperation(): boolean {
        return this.operation(shapeOperation);
    }
    isUnsafeOperation(): boolean {
        return this.operation(unsafeOperation);
    }
    isMoveOperation(): boolean {
        return this.operation(moveOperation);
    }
    isCloneOperation(): boolean {
        return this.operation(cloneOperation);
    }
    isReplaceOperation(): boolean {
        return this.operation(replaceOperation);
    }

    primitive(): Primitive | null {
        const meaning = this.meaning;
        return is<Primitive>(meaning) ? meaning : null;
    }

    private qualifier(expected: Qualifier): boolean {
        const meaning = this.meaning;
        return is<Qualifier>(meaning) && meaning.same(expected);
    }

    isMutableAccess(): boolean {
        return this.qualifier(mutableAccess);
    }
    isOriginContract(): boolean {
        return this.qualifier(originContract);
    }
    isBorrowAccess(): boolean {
        return this.qualifier(borrowAccess);
    }
    isOwnedAccess(): boolean {
        return this.qualifier(ownedAccess);
    }
    isQuotedAccess(): boolean {
        return this.qualifier(quotedAccess);
    }
    isConstructorBound(): boolean {
        return this.qualifier(constructorBound);
    }
    isUnsafeClaim(): boolean {
        return this.qualifier(unsafeClaim);
    }
    isTypeIdentity(): boolean {
        return this.operation(typeIdentity);
    }
    isNonNull(): boolean {
        return this.qualifier(nonNull);
    }
    isMustNotSuspend(): boolean {
        return this.qualifier(mustNotSuspend);
    }
    isThreadBound(): boolean {
        return this.qualifier(threadAffinity);
    }
    isOnce(): boolean {
        return this.qualifier(onceCallable);
    }

    private decoration(expected: Decoration): boolean {
        const meaning = this.meaning;
        return is<Decoration>(meaning) && meaning.same(expected);
    }

    isReferenceDecorator(): boolean {
        return this.decoration(referenceDecorator);
    }
    isDropDecorator(): boolean {
        return this.decoration(dropDecorator);
    }
    isFinishDecorator(): boolean {
        return this.decoration(finishDecorator);
    }
}

export function typeRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) {
        return null;
    }
    const meaning = binding.meaning;
    if (is<Decoration | CoreMarker | Primitive | WrappingOperator>(meaning)) {
        return null;
    }
    if (is<Operation>(meaning) && !binding.isCharacter() && !meaning.same(comptimeOperation)) {
        return null;
    }
    return binding;
}

export function valueRole(binding: CoreDeclaration | null): CoreDeclaration | null {
    if (binding === null) {
        return null;
    }
    const meaning = binding.meaning;
    if (binding.isQuotedAccess()) {
        return binding;
    }
    if (is<Library>(meaning)) {
        return meaning.constructible() ? binding : null;
    }
    return is<Qualifier>(meaning) || binding.isCapability() ? null : binding;
}

function spelling(meaning: Meaning): string {
    if (is<NumericOperator>(meaning)) {
        return meaning.label;
    }
    if (is<NumericDomain>(meaning)) {
        return meaning.name();
    }
    if (is<Library>(meaning)) {
        return meaning.name();
    }
    if (is<Primitive>(meaning)) {
        return meaning.name;
    }
    if (is<WrappingOperator>(meaning)) {
        return meaning.name;
    }
    if (is<Operation>(meaning)) {
        return meaning.name;
    }
    if (is<CoreMarker>(meaning)) {
        return meaning.name;
    }
    if (is<Qualifier>(meaning)) {
        return meaning.name;
    }
    if (is<Decoration>(meaning)) {
        return meaning.name;
    }
    if (is<TransferCapability>(meaning)) {
        return meaning.name;
    }
    if (is<PlainCapability>(meaning)) {
        return meaning.name;
    }
    return meaning.name;
}

// Each declaration has one identity, shared by every import. The string syntax has no home module.
export class CoreCatalog {
    private names: TextIndex;
    private declarations: Arena<CoreDeclaration>;

    constructor() {
        this.names = new TextIndex(0xffff_ffff);
        this.declarations = new Arena<CoreDeclaration>();
        this.numbers();
        this.declare(referenceDecorator, "lang:classes");
        this.declare(dropDecorator, "lang:classes");
        this.declare(finishDecorator, "lang:classes");
        this.declare(mutableAccess, "lang:ownership");
        this.declare(opAdd, "lang:capabilities");
        this.declare(opSubtract, "lang:capabilities");
        this.declare(opMultiply, "lang:capabilities");
        this.declare(opDivide, "lang:capabilities");
        this.declare(opRemainder, "lang:capabilities");
        this.declare(copyable, "lang:capabilities");
        this.declare(implicitlyCopyable, "lang:capabilities");
        this.declare(plainStorage, "lang:capabilities");
        this.declare(cloneOperation, "lang:ownership");
        this.declare(patternOperation, "lang:basics");
        this.declare(shapeOperation, "lang:comptime");
        this.declare(constructorBound, "lang:comptime");
        this.declare(wrappingAdd, "lang:arithmetic");
        this.declare(wrappingSubtract, "lang:arithmetic");
        this.declare(wrappingMultiply, "lang:arithmetic");
        this.declare(wrappingNegate, "lang:arithmetic");
        this.declare(wrappingPower, "lang:arithmetic");
        this.declare(operatorTable, "lang:arithmetic");
        this.declare(comptimeOperation, "lang:comptime");
        this.declare(codeOperation, "lang:comptime");
        this.declare(moveOperation, "lang:ownership");
        this.declare(replaceOperation, "lang:storage");
        this.carriers();
        this.declare(librarySlice, "lang:collections");
        this.declare(ownedAccess, "lang:ownership");
        this.declare(quotedAccess, "lang:ast");
        this.declare(borrowAccess, "lang:ownership");
        this.declare(originContract, "lang:ownership");
        this.declare(unsafeOperation, "lang:unsafe");
        this.declare(unsafeClaim, "lang:unsafe");
        this.declare(libraryTask, "lang:basics");
        this.declare(librarySequence, "lang:sequences");
        this.declare(libraryAsyncSequence, "lang:sequences");
        this.declare(libraryError, "lang:basics");
        this.declare(character, "lang:basics");
        this.declare(sendable, "lang:capabilities");
        this.declare(shareable, "lang:capabilities");
        this.declare(typeIdentity, "lang:ast");
        this.declare(nonNull, "lang:capabilities");
        this.declare(mustNotSuspend, "lang:capabilities");
        this.declare(threadAffinity, "lang:capabilities");
        this.declare(onceCallable, "lang:ownership");
        this.markers();
    }

    private carriers(this: mut<CoreCatalog>): void {
        this.declare(libraryBlock, "lang:storage");
        this.declare(primAllocate, "lang:storage");
        this.declare(primCapacity, "lang:storage");
        this.declare(primPut, "lang:storage");
        this.declare(primRead, "lang:storage");
        this.declare(primEdit, "lang:storage");
        this.declare(primTake, "lang:storage");
        this.declare(primEnd, "lang:storage");
        this.declare(primTransfer, "lang:storage");
        this.declare(primSlide, "lang:storage");
        this.declare(primFree, "lang:storage");
        this.declare(libraryUnsafeCell, "lang:cell");
        this.declare(primEnclose, "lang:cell");
        this.declare(primOpen, "lang:cell");
        this.declare(primExclusive, "lang:cell");
        this.declare(primAccess, "lang:cell");
        this.declare(primInspect, "lang:cell");
        this.declare(libraryWord, "lang:atomic");
        this.declare(primInit, "lang:atomic");
        this.declare(primLoad, "lang:atomic");
        this.declare(primStore, "lang:atomic");
        this.declare(primExchange, "lang:atomic");
        this.declare(primCompareExchange, "lang:atomic");
        this.declare(primFetchAdd, "lang:atomic");
    }

    private numbers(this: mut<CoreCatalog>): void {
        this.declare(domainInt8, "lang:numbers");
        this.declare(domainInt16, "lang:numbers");
        this.declare(domainInt32, "lang:numbers");
        this.declare(domainInt64, "lang:numbers");
        this.declare(domainInt128, "lang:numbers");
        this.declare(domainUInt8, "lang:numbers");
        this.declare(domainUInt16, "lang:numbers");
        this.declare(domainUInt32, "lang:numbers");
        this.declare(domainUInt64, "lang:numbers");
        this.declare(domainUInt128, "lang:numbers");
        this.declare(domainFloat16, "lang:numbers");
        this.declare(domainBFloat16, "lang:numbers");
        this.declare(domainFloat32, "lang:numbers");
        this.declare(domainFloat64, "lang:numbers");
    }

    private markers(this: mut<CoreCatalog>): void {
        this.declare(directive, "lang:attributes");
        this.declare(attrInline, "lang:attributes");
        this.declare(attrAlign, "lang:attributes");
        this.declare(attrPacked, "lang:attributes");
        this.declare(attrCname, "lang:attributes");
        this.declare(attrDeprecated, "lang:attributes");
        this.declare(attrNative, "lang:attributes");
    }

    private declare(this: mut<CoreCatalog>, meaning: Meaning, home: string): void {
        const name = spelling(meaning);
        const slot = this.names.intern(name);
        if (slot === null || slot !== this.declarations.count()) {
            throw new Error("Duplicate core declaration");
        }
        this.declarations.add(new CoreDeclaration(new Id<CoreDeclaration>(slot), name, meaning, home));
    }

    count(): uint32 {
        return this.declarations.count();
    }

    at(position: uint32): CoreDeclaration {
        return this.declarations.at(new Id<CoreDeclaration>(position));
    }

    lookup(name: string): CoreDeclaration | null {
        const slot = this.names.lookup(name);
        return slot === null ? null : this.at(slot);
    }
}
