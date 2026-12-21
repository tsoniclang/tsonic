import { mutableMode, readMode, type ResultBinding, type ResultBindingId, ResultBindings, type ResultMode, valueMode } from "./origins.js";
import { allocateWords, readWord, type Words, writeWord } from "../platform/words.js";
import type { ConstantNumber, RuntimeValue } from "./value.js";
import { unreachable, libraryArity, type AtomKind, type LibraryKind, type NonVoidKind, type NumericKind, type ThreadCapability, type TransferCapability } from "../model/core.js";
import { type DeclarationId, sameTypeId, TypeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { nextMergeWidth, OrderedPositions } from "../model/order.js";
import type { Span } from "../model/span.js";
import { Error, invalidRange, isUint32, type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import { Uint32Vector } from "../platform/uint32-vector.js";

export type PrimitiveKind = AtomKind | "Void";
export type TypeKind = NonVoidKind | "Void";

export function numeric(kind: TypeKind): NumericKind | null {
    if (kind === "Void" || kind === "Boolean" || kind === "String" || kind === "Never" || kind === "Absence"
        || kind === "FixedArray" || kind === "Fin" || kind === "Shared" || kind === "Weak" || kind === "Atomic"
        || kind === "Mutex" || kind === "Guard" || kind === "Task" || kind === "Sequence" || kind === "Error"
        || kind === "Interface" || kind === "Nominal" || kind === "Application" || kind === "Wildcard"
        || kind === "StaticValue" || kind === "TypeConstructor" || kind === "Self" || kind === "Variable"
        || kind === "Callable" || kind === "Union") {
        return null;
    }
    return kind;
}

export function atomicDomain(kind: TypeKind): boolean {
    return kind === "Boolean" || (numeric(kind) !== null && kind !== "Float32" && kind !== "Float64");
}

function libraryTag(kind: LibraryKind): uint32 {
    if (kind === "FixedArray") return 0;
    if (kind === "Fin") return 1;
    if (kind === "Shared") return 2;
    if (kind === "Weak") return 3;
    if (kind === "Atomic") return 4;
    if (kind === "Mutex") return 5;
    if (kind === "Guard") return 6;
    if (kind === "Task") return 7;
    if (kind === "Sequence") return 8;
    if (kind === "Error") return 9;
    return unreachable(kind);
}

export function libraryKind(kind: TypeKind): LibraryKind | null {
    if (kind === "FixedArray" || kind === "Fin" || kind === "Shared" || kind === "Weak" || kind === "Atomic"
        || kind === "Mutex" || kind === "Guard" || kind === "Task" || kind === "Sequence" || kind === "Error") {
        return kind;
    }
    return null;
}

export class TypeList {
    private slots: Uint32Vector;

    constructor() { this.slots = new Uint32Vector(0xffff_ffff); }

    pop(this: mut<TypeList>): TypeId { return new TypeId(this.slots.pop()); }

    clear(this: mut<TypeList>): void { this.slots.clear(); }
    append(this: mut<TypeList>, type: TypeId): void { this.slots.append(type.index()); }
    count(): uint32 { return this.slots.count(); }
    at(position: uint32): TypeId { return new TypeId(this.slots.at(position)); }
}

class PassingMode implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Invalid input convention");
        this.code = code;
    }

    index(): uint32 { return this.code; }
    read(): boolean { return this.code === 0; }
    mutable(): boolean { return this.code === 1; }
    owned(): boolean { return this.code === 2; }
    same(other: PassingMode): boolean { return this.code === other.code; }
    local(): ResultMode { return this.read() ? readMode : this.mutable() ? mutableMode : valueMode; }
}

export const readPassing = new PassingMode(0);
export const mutablePassing = new PassingMode(1);
export const ownedPassing = new PassingMode(2);
export type { PassingMode };

function decodeMode(code: uint32): PassingMode {
    if (code === readPassing.index()) return readPassing;
    if (code === mutablePassing.index()) return mutablePassing;
    if (code === ownedPassing.index()) return ownedPassing;
    throw new Error("Invalid input convention");
}

export class ParameterList {
    private inputs: TypeList;
    private modes: Uint32Vector;

    constructor() {
        this.inputs = new TypeList();
        this.modes = new Uint32Vector(0xffff_ffff);
    }

    clear(this: mut<ParameterList>): void {
        this.inputs.clear();
        this.modes.clear();
    }

    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void {
        this.inputs.append(type);
        this.modes.append(access.index());
    }

    types(): borrow<TypeList> { return this.inputs; }

    access(position: uint32): PassingMode {
        return decodeMode(this.modes.at(position));
    }
}

export class Partition implements ImplicitlyCopyable {
    readonly matched: TypeId;
    readonly remaining: TypeId;

    constructor(matched: TypeId, remaining: TypeId) {
        this.matched = matched;
        this.remaining = remaining;
    }
}

class TypeRange implements ImplicitlyCopyable {
    readonly domain: uint32;
    readonly start: uint32;
    readonly count: uint32;

    readonly open: boolean;
    readonly patterned: boolean;

    constructor(domain: uint32, start: uint32, count: uint32, open: boolean, patterned: boolean) {
        this.patterned = patterned;
        this.open = open;
        this.domain = domain;
        this.start = start;
        this.count = count;
    }
}

class Signature {
    readonly kind: "Callable";
    readonly inputs: TypeRange;
    readonly accessStart: uint32;
    readonly accessMask: uint32;
    readonly result: TypeId;
    readonly binding: ResultBindingId;

    readonly open: boolean;
    readonly patterned: boolean;

    constructor(inputs: TypeRange, accessStart: uint32, accessMask: uint32, result: TypeId, binding: ResultBindingId, openResult: boolean,
        patternedResult: boolean) {
        this.kind = "Callable";
        this.patterned = inputs.patterned || patternedResult;
        this.open = inputs.open || openResult;
        this.binding = binding;
        this.accessMask = accessMask;
        this.accessStart = accessStart;
        this.inputs = inputs;
        this.result = result;
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly kind: "Variable";
    readonly declaration: DeclarationId;
    readonly position: uint32;

    constructor(declaration: DeclarationId, position: uint32) {
        this.kind = "Variable";
        this.declaration = declaration;
        this.position = position;
    }
}

class Primitive {
    readonly kind: PrimitiveKind;
    constructor(kind: PrimitiveKind) { this.kind = kind; }
}

class Union {
    readonly kind: "Union";
    readonly alternatives: TypeRange;
    constructor(alternatives: TypeRange) {
        this.kind = "Union";
        this.alternatives = alternatives;
    }
}

class LibraryType {
    readonly kind: LibraryKind;
    readonly actuals: TypeRange;

    constructor(kind: LibraryKind, actuals: TypeRange) {
        this.kind = kind;
        this.actuals = actuals;
    }
}

class Nominal {
    readonly kind: "Nominal" | "Interface";
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;

    readonly fixed: boolean;

    constructor(kind: "Nominal" | "Interface", declaration: DeclarationId, actuals: TypeRange, fixed: boolean) {
        this.kind = kind;
        this.fixed = fixed;
        this.declaration = declaration;
        this.actuals = actuals;
    }
}

class ConstructorType implements ImplicitlyCopyable {
    readonly kind: "TypeConstructor";
    readonly declaration: DeclarationId;
    readonly arity: uint32;
    readonly template: TypeId;

    constructor(declaration: DeclarationId, arity: uint32, template: TypeId) {
        this.kind = "TypeConstructor";
        this.declaration = declaration;
        this.arity = arity;
        this.template = template;
    }
}

class Application {
    readonly kind: "Application";
    readonly head: TypeId;
    readonly actuals: TypeRange;

    constructor(head: TypeId, actuals: TypeRange) {
        this.kind = "Application";
        this.head = head;
        this.actuals = actuals;
    }
}

class Self {
    readonly kind: "Self";
    readonly contract: DeclarationId;

    constructor(contract: DeclarationId) {
        this.kind = "Self";
        this.contract = contract;
    }
}

class Wildcard {
    readonly kind: "Wildcard";

    constructor() {
        this.kind = "Wildcard";
    }
}

class StaticValue {
    readonly kind: "StaticValue";
    readonly domain: TypeId;
    readonly value: ConstantNumber | boolean;

    constructor(domain: TypeId, value: ConstantNumber | boolean) {
        this.kind = "StaticValue";
        this.domain = domain;
        this.value = value;
    }
}

type TypeRow = LibraryType | StaticValue | Wildcard | Application | ConstructorType | Self | Primitive | Signature | Variable | Union | Nominal;

const primitiveCount: uint32 = 15;

function primitiveSlot(kind: PrimitiveKind): uint32 {
    if (kind === "Int8") return 0;
    if (kind === "Int16") return 1;
    if (kind === "Int32") return 2;
    if (kind === "Int64") return 3;
    if (kind === "UInt8") return 4;
    if (kind === "UInt16") return 5;
    if (kind === "UInt32") return 6;
    if (kind === "UInt64") return 7;
    if (kind === "Float32") return 8;
    if (kind === "Float64") return 9;
    if (kind === "Boolean") return 10;
    if (kind === "String") return 11;
    if (kind === "Never") return 12;
    if (kind === "Absence") return 13;
    if (kind === "Void") return 14;
    throw new Error("Invalid primitive kind");
}

class Environment implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly domain: uint32;
    readonly owner: DeclarationId;
    readonly self: TypeId | null;
    readonly start: uint32;
    readonly count: uint32;

    constructor(scope: uint32, domain: uint32, owner: DeclarationId, self: TypeId | null, start: uint32, count: uint32) {
        this.domain = domain;
        this.scope = scope;
        this.owner = owner;
        this.self = self;
        this.start = start;
        this.count = count;
    }
}

export type { Environment };

class Environments {
    ordinary: PairIndex;
    claims: PairIndex;
    rows: List<Environment>;

    constructor() {
        this.ordinary = new PairIndex();
        this.claims = new PairIndex();
        this.rows = createList<Environment>();
    }
}

export class Types {
    private environments: Environments | null;
    private rows: List<TypeRow>;
    private hole: TypeId | null;
    private primitives: Words;
    private variables: PairIndex;
    private constructors: PairIndex;
    private applications: PairIndex;
    private kinds: PairIndex;
    private staticDomains: PairIndex;
    private bitPatterns: PairIndex;
    private constants: PairIndex;
    private prefixes: PairIndex;
    private signatures: PairIndex;
    private results: PairIndex;
    private bindings: ResultBindings;
    private modePrefixes: PairIndex;
    private callInputs: PairIndex;
    private modes: Uint32Vector;
    private nominals: PairIndex;
    private libraries: PairIndex;
    private error: TypeId | null;
    private storageInstances: TypeList | null;
    private storageHead: uint32;
    private sends: PairIndex | null;
    private shares: PairIndex | null;
    private copyRights: PairIndex;
    private unions: PairIndex;
    private slots: TypeList;

    constructor() {
        this.environments = new Environments();
        this.rows = createList<TypeRow>();
        this.hole = null;
        this.variables = new PairIndex();
        this.constructors = new PairIndex();
        this.applications = new PairIndex();
        this.kinds = new PairIndex();
        this.staticDomains = new PairIndex();
        this.bitPatterns = new PairIndex();
        this.constants = new PairIndex();
        this.prefixes = new PairIndex();
        this.signatures = new PairIndex();
        this.results = new PairIndex();
        this.bindings = new ResultBindings();
        this.modePrefixes = new PairIndex();
        this.callInputs = new PairIndex();
        this.modes = new Uint32Vector(0xffff_ffff);
        this.nominals = new PairIndex();
        this.libraries = new PairIndex();
        this.error = null;
        this.storageInstances = null;
        this.storageHead = 0;
        this.sends = null;
        this.shares = null;
        this.copyRights = new PairIndex();
        this.unions = new PairIndex();
        this.slots = new TypeList();
        this.primitives = allocateWords(primitiveCount);
    }

    count(): uint32 { return rowCount(this.rows); }
    kind(id: TypeId): TypeKind { return rowAt(this.rows, id.index()).kind; }

    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId {
        const type = new TypeId(rowCount(this.rows));
        appendRow<TypeRow>(this.rows, new Self(contract));
        return type;
    }

    selfOwner(id: TypeId): DeclarationId {
        const self = rowAt(this.rows, id.index());
        if (self.kind !== "Self") throw new Error("Expected interface self");
        return self.contract;
    }

    private signature(id: owned<TypeId>): borrow<Signature> {
        const row = rowAt(this.rows, id.index());
        if (row.kind !== "Callable") throw new Error("Expected callable type");
        return row;
    }

    resultBindingId(id: TypeId): ResultBindingId { return this.signature(id).binding; }
    resultBinding(id: owned<TypeId>): borrow<ResultBinding> { return this.binding(this.resultBindingId(id)); }

    binding(id: owned<ResultBindingId>): borrow<ResultBinding> { return this.bindings.at(id); }
    ownedBinding(): ResultBindingId { return this.bindings.owned; }

    internBinding(this: mut<Types>, binding: owned<ResultBinding>): ResultBindingId {
        return this.bindings.intern(binding);
    }
    resultType(id: TypeId): TypeId { return this.signature(id).result; }
    domain(id: TypeId): uint32 { return this.signature(id).inputs.domain; }
    parameterCount(id: TypeId): uint32 { return this.signature(id).inputs.count; }

    hasMutableInput(id: TypeId): boolean { return (this.signature(id).accessMask & mutablePassing.index()) !== 0; }
    hasNonReadInput(id: TypeId): boolean { return this.signature(id).accessMask !== 0; }

    parameterAccess(id: TypeId, position: uint32): PassingMode {
        const signature = this.signature(id);
        if (!isUint32(position) || position >= signature.inputs.count) invalidRange("Invalid parameter position");
        return decodeMode(this.modes.at(signature.accessStart + position));
    }

    parameterType(id: TypeId, position: uint32): TypeId {
        const signature = this.signature(id).inputs;
        if (!isUint32(position) || position >= signature.count) invalidRange("Invalid parameter position");
        return this.slots.at(signature.start + position);
    }

    private knownPrimitive(slot: uint32): TypeId | null {
        const end = readWord(this.primitives, slot);
        return end === 0 ? null : new TypeId(end - 1);
    }

    valueType(value: RuntimeValue): TypeId {
        if (value !== true && value !== false && value !== "Absence"
            && value.kind !== "Number" && value.kind !== "Text") return value.type;
        const kind = value === true || value === false ? "Boolean" : value === "Absence" ? value
            : value.kind === "Text" ? "String" : value.domain;
        const id = this.knownPrimitive(primitiveSlot(kind));
        if (id === null) throw new Error("Missing constant domain");
        return id;
    }

    primitive(this: mut<Types>, kind: PrimitiveKind): TypeId {
        const slot = primitiveSlot(kind);
        const known = this.knownPrimitive(slot);
        if (known !== null) return known;
        const id = new TypeId(this.count());
        appendRow<TypeRow>(this.rows, new Primitive(kind));
        writeWord(this.primitives, slot, rowCount(this.rows));
        return id;
    }

    declareKind(this: mut<Types>, owner: DeclarationId, position: uint32, arity: uint32): void {
        if (arity === 0 || this.kinds.insert(owner.index(), position, arity) !== null) throw new Error("Invalid kind binder");
    }

    binderArity(owner: DeclarationId, position: uint32): uint32 {
        return this.kinds.lookup(owner.index(), position) ?? 0;
    }

    declareStatic(this: mut<Types>, owner: DeclarationId, position: uint32, domain: TypeId): void {
        if (this.staticDomains.insert(owner.index(), position, domain.index()) !== null) throw new Error("Duplicate static binder");
    }

    binderDomain(owner: DeclarationId, position: uint32): TypeId | null {
        const index = this.staticDomains.lookup(owner.index(), position);
        return index === null ? null : new TypeId(index);
    }

    staticDomain(term: TypeId): TypeId | null {
        const row = rowAt(this.rows, term.index());
        if (row.kind === "Variable") return this.binderDomain(row.declaration, row.position);
        return row.kind === "StaticValue" ? row.domain : null;
    }

    staticValue(term: TypeId): ConstantNumber | boolean {
        const row = rowAt(this.rows, term.index());
        if (row.kind !== "StaticValue") throw new Error("Not a closed static argument");
        return row.value;
    }

    constant(this: mut<Types>, value: ConstantNumber | boolean): TypeId {
        const domain = this.primitive(value === true || value === false ? "Boolean" : value.domain);
        const next = this.bitPatterns.count();
        const key = value === true || value === false ? value ? 1 : 0
            : this.bitPatterns.insert(value.bits.low, value.bits.high, next) ?? next;
        const index = this.count();
        const prior = this.constants.insert(domain.index(), key, index);
        if (prior !== null) return new TypeId(prior);
        appendRow<TypeRow>(this.rows, new StaticValue(domain, value));
        return new TypeId(index);
    }

    wildcard(this: mut<Types>): TypeId {
        if (this.hole === null) {
            this.hole = new TypeId(this.count());
            appendRow<TypeRow>(this.rows, new Wildcard());
        }
        return this.hole;
    }

    patterned(type: TypeId): boolean {
        if (this.hole === null) return false;
        const row = rowAt(this.rows, type.index());
        if (row.kind === "Wildcard") return true;
        if (row.kind === "Application" || row.kind === "FixedArray" || row.kind === "Fin" || row.kind === "Shared"
            || row.kind === "Weak" || row.kind === "Atomic" || row.kind === "Mutex" || row.kind === "Guard"
            || row.kind === "Task" || row.kind === "Sequence" || row.kind === "Error" || row.kind === "Interface"
            || row.kind === "Nominal") {
            return row.actuals.patterned;
        }
        if (row.kind === "Callable") return row.patterned;
        if (row.kind === "Union") return row.alternatives.patterned;
        return false;
    }

    open(type: TypeId): boolean {
        const row = rowAt(this.rows, type.index());
        if (row.kind === "Variable" || row.kind === "Application" || row.kind === "Self") return true;
        if (row.kind === "FixedArray" || row.kind === "Fin" || row.kind === "Shared" || row.kind === "Weak"
            || row.kind === "Atomic" || row.kind === "Mutex" || row.kind === "Guard" || row.kind === "Task"
            || row.kind === "Sequence" || row.kind === "Error" || row.kind === "Interface" || row.kind === "Nominal") {
            return row.actuals.open;
        }
        if (row.kind === "Callable") return row.open;
        if (row.kind === "Union") return row.alternatives.open;
        return false;
    }

    constructorArity(type: TypeId): uint32 {
        const row = rowAt(this.rows, type.index());
        if (row.kind === "Variable") return this.binderArity(row.declaration, row.position);
        return row.kind === "TypeConstructor" ? row.arity : 0;
    }

    constructorType(this: mut<Types>, owner: DeclarationId, arity: uint32, template: TypeId): TypeId {
        const next = this.count();
        const known = this.constructors.insert(owner.index(), 0, next);
        if (known !== null) return new TypeId(known);
        appendRow<TypeRow>(this.rows, new ConstructorType(owner, arity, template));
        return new TypeId(next);
    }

    constructorInfo(type: TypeId): ConstructorType {
        const row = rowAt(this.rows, type.index());
        if (row.kind !== "TypeConstructor") throw new Error("Expected a type constructor");
        return row;
    }

    application(this: mut<Types>, head: TypeId, argumentsList: TypeList): TypeId {
        if (this.kind(head) !== "Variable" || argumentsList.count() === 0
            || this.constructorArity(head) !== argumentsList.count()) throw new Error("Invalid abstract application");
        const domain = this.internSequence(argumentsList);
        const next = this.count();
        const known = this.applications.insert(head.index(), domain, next);
        if (known !== null) return new TypeId(known);
        const range = this.retain(domain, argumentsList);
        appendRow<TypeRow>(this.rows, new Application(head, range));
        return new TypeId(next);
    }

    applicationHead(type: TypeId): TypeId {
        const row = rowAt(this.rows, type.index());
        if (row.kind !== "Application") throw new Error("Expected an abstract application");
        return row.head;
    }

    parameter(this: mut<Types>, declaration: DeclarationId, position: uint32): TypeId {
        const index = this.count();
        const known = this.variables.insert(declaration.index(), position, index);
        if (known !== null) return new TypeId(known);
        appendRow<TypeRow>(this.rows, new Variable(declaration, position));
        return new TypeId(index);
    }

    variable(id: TypeId): Variable {
        const variable = rowAt(this.rows, id.index());
        if (variable.kind !== "Variable") throw new Error("Expected a type variable");
        return variable;
    }

    internSequence(this: mut<Types>, items: TypeList): uint32 {
        let prefix: uint32 = 0;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            prefix = this.extendSequence(prefix, items.at(position));
        }
        return prefix;
    }

    sequence(items: Environment | null, receiver: TypeId | null): uint32 | null {
        const prefix = items === null ? 0 : items.domain;
        return receiver === null ? prefix : this.prefixes.lookup(prefix, receiver.index());
    }

    extendSequence(this: mut<Types>, prefix: uint32, type: TypeId): uint32 {
        this.kind(type);
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prefix, type.index(), next) ?? next;
    }

    receiverEnvironment(this: mut<Types>, receiver: TypeId): Environment {
        if (this.environments === null) throw new Error("Closed substitutions");
        const owner = this.nominalOwner(receiver);
        const range = this.actuals(receiver);
        const next = rowCount(this.environments.rows);
        const prior = this.environments.ordinary.insert(owner.index(), range.domain, next);
        if (prior !== null) return rowAt(this.environments.rows, prior);
        const environment = new Environment(next, range.domain, owner, null, range.start, range.count);
        appendRow(this.environments.rows, environment);
        return environment;
    }

    environment(this: mut<Types>, owner: DeclarationId, argumentsList: TypeList, self: TypeId | null): Environment {
        if (this.environments === null) throw new Error("Closed substitutions");
        const domain = this.internSequence(argumentsList);
        const key = self === null ? domain : this.extendSequence(domain, self);
        const next = rowCount(this.environments.rows);
        const prior = self === null ? this.environments.ordinary.insert(owner.index(), key, next)
            : this.environments.claims.insert(owner.index(), key, next);
        if (prior !== null) return rowAt(this.environments.rows, prior);
        const start = this.slots.count();
        for (let slot: uint32 = 0; slot < argumentsList.count(); slot += 1) this.slots.append(argumentsList.at(slot));
        const environment = new Environment(next, domain, owner, self, start, argumentsList.count());
        appendRow(this.environments.rows, environment);
        return environment;
    }

    substitutionArgument(environment: Environment, position: uint32): TypeId {
        if (!isUint32(position) || position >= environment.count) invalidRange("Invalid substitution argument");
        return this.slots.at(environment.start + position);
    }

    closeEnvironments(this: mut<Types>): void { this.environments = null; }

    private retain(this: mut<Types>, domain: uint32, items: TypeList): TypeRange {
        const start = this.slots.count();
        let open = false;
        let patterned = false;
        for (let position: uint32 = 0; position < items.count(); position += 1) {
            const item = items.at(position);
            this.slots.append(item);
            if (!open) open = this.open(item);
            if (!patterned) patterned = this.patterned(item);
        }
        return new TypeRange(domain, start, items.count(), open, patterned);
    }

    callable(this: mut<Types>, parameters: ParameterList, result: TypeId, binding: ResultBindingId): TypeId {
        this.kind(result);
        const referents = parameters.types();
        const domain = this.internSequence(referents);
        let prefix: uint32 = 0;
        let mask: uint32 = 0;
        for (let slot: uint32 = 0; slot < referents.count(); slot += 1) {
            const mode = parameters.access(slot).index();
            if (mode === 0) continue;
            mask |= mode;
            const next = this.modePrefixes.count() + 1;
            const position = this.modePrefixes.insert(prefix, slot, next) ?? next;
            const step = this.modePrefixes.count() + 1;
            prefix = this.modePrefixes.insert(position, mode, step) ?? step;
        }
        const next = this.callInputs.count();
        const inputs = this.callInputs.insert(domain, prefix, next) ?? next;
        const index = this.count();
        const position = this.results.count();
        const output = this.results.insert(result.index(), binding.index(), position) ?? position;
        const known = this.signatures.insert(inputs, output, index);
        if (known !== null) return new TypeId(known);
        const start = this.modes.count();
        for (let slot: uint32 = 0; slot < referents.count(); slot += 1) {
            this.modes.append(parameters.access(slot).index());
        }
        const range = this.retain(domain, referents);
        const open = this.open(result);
        const patterned = this.patterned(result);
        appendRow<TypeRow>(this.rows, new Signature(range, start, mask, result, binding, open, patterned));
        return new TypeId(index);
    }

    errorType(this: mut<Types>): TypeId {
        if (this.error === null) this.error = this.library("Error", new TypeList());
        return this.error;
    }

    library(this: mut<Types>, kind: LibraryKind, actuals: TypeList): TypeId {
        const width = libraryArity(kind);
        if (actuals.count() !== width) throw new Error("Wrong library arity");
        if (kind === "FixedArray" || kind === "Fin") {
            const extent = actuals.at(width - 1);
            if (this.kind(extent) !== "Wildcard" && !sameTypeId(this.staticDomain(extent), this.primitive("UInt32"))) {
                throw new Error("Wrong collection extent");
            }
        }
        const domain = this.internSequence(actuals);
        const index = this.count();
        const prior = this.libraries.insert(libraryTag(kind), domain, index);
        if (prior !== null) return new TypeId(prior);
        const range = this.retain(domain, actuals);
        appendRow<TypeRow>(this.rows, new LibraryType(kind, range));
        return new TypeId(index);
    }

    extent(type: TypeId): TypeId {
        const kind = this.kind(type);
        if (kind !== "FixedArray" && kind !== "Fin") throw new Error("Not a collection");
        return this.argument(type, kind === "FixedArray" ? 1 : 0);
    }

    size(term: TypeId): uint32 | null {
        if (this.kind(term) !== "StaticValue") return null;
        const value = this.staticValue(term);
        if (value === true || value === false || value.domain !== "UInt32") throw new Error("Not an extent");
        return value.bits.low;
    }

    projectsStorage(type: TypeId): boolean {
        const row = rowAt(this.rows, type.index());
        if (row.kind === "TypeConstructor") return true;
        return row.kind === "StaticValue" && row.value !== true && row.value !== false
            && row.value.domain === "UInt32" && row.value.bits.low === 0;
    }

    nominal(this: mut<Types>, declaration: DeclarationId, actuals: TypeList, kind: "Nominal" | "Interface"): TypeId {
        const domain = this.internSequence(actuals);
        const index = this.count();
        const known = this.nominals.insert(declaration.index(), domain, index);
        if (known !== null) return new TypeId(known);
        const type = new TypeId(index);
        const range = this.retain(domain, actuals);
        let fixed = false;
        if (kind === "Nominal" && !range.patterned && (this.constructors.count() !== 0 || this.staticDomains.count() !== 0)) {
            for (let slot: uint32 = 0; slot < actuals.count(); slot += 1) {
                if (this.projectsStorage(actuals.at(slot))) {
                    fixed = true;
                    if (this.storageInstances === null) this.storageInstances = new TypeList();
                    this.storageInstances.append(type);
                    break;
                }
            }
        }
        appendRow<TypeRow>(this.rows, new Nominal(kind, declaration, range, fixed));
        return type;
    }

    specializedStorage(type: TypeId): boolean { return this.instance(type).fixed; }

    // Closing an instance can enqueue others. Return only the ID, in discovery order.
    nextStorageInstance(this: mut<Types>): TypeId | null {
        if (this.storageInstances === null) return null;
        if (this.storageInstances.count() === 0) {
            this.storageInstances = null;
            return null;
        }
        const instance = this.storageInstances.at(this.storageHead);
        this.storageHead += 1;
        if (this.storageHead === this.storageInstances.count()) {
            this.storageHead = 0;
            this.storageInstances.clear();
        }
        return instance;
    }

    private instance(id: owned<TypeId>): borrow<Nominal> {
        const row = rowAt(this.rows, id.index());
        if (row.kind !== "Nominal" && row.kind !== "Interface") throw new Error("Expected nominal type");
        return row;
    }

    private transfer(owner: DeclarationId, key: uint32): TransferCapability | null {
        const claim = this.copyRights.lookup(owner.index(), key);
        if (claim === null) return null;
        return claim === 2 ? "ImplicitlyCopyable" : claim === 1 ? "Copyable" : "Movable";
    }

    nominalCapability(id: TypeId): TransferCapability {
        return this.transfer(this.nominalOwner(id), 0) ?? "Movable";
    }

    declareTransfer(this: mut<Types>, owner: DeclarationId, slot: uint32 | null, capability: TransferCapability): void {
        const level = capability === "ImplicitlyCopyable" ? 2 : capability === "Copyable" ? 1 : 0;
        if (this.copyRights.insert(owner.index(), slot === null ? 0 : slot + 1, level) !== null) throw new Error("Duplicate transfer bound");
    }

    declareThread(this: mut<Types>, owner: DeclarationId, slot: uint32, requirement: ThreadCapability): void {
        if (requirement === "Sendable") {
            if (this.sends === null) this.sends = new PairIndex();
            this.sends.insert(owner.index(), slot, 0);
        } else {
            if (this.shares === null) this.shares = new PairIndex();
            this.shares.insert(owner.index(), slot, 0);
        }
    }

    threadBound(owner: DeclarationId, slot: uint32, requirement: ThreadCapability): boolean {
        if (requirement === "Sendable") return this.sends !== null && this.sends.lookup(owner.index(), slot) !== null;
        return this.shares !== null && this.shares.lookup(owner.index(), slot) !== null;
    }

    threadConstrained(owner: DeclarationId, slot: uint32): boolean {
        return this.threadBound(owner, slot, "Sendable") || this.threadBound(owner, slot, "Shareable");
    }

    transferBound(owner: DeclarationId, slot: uint32): TransferCapability | null {
        return this.transfer(owner, slot + 1);
    }

    nominalOwner(id: TypeId): DeclarationId { return this.instance(id).declaration; }

    private actuals(id: TypeId): TypeRange {
        const row = rowAt(this.rows, id.index());
        if (row.kind === "Interface" || row.kind === "Nominal" || row.kind === "Application" || row.kind === "FixedArray"
            || row.kind === "Fin" || row.kind === "Shared" || row.kind === "Weak" || row.kind === "Atomic"
            || row.kind === "Mutex" || row.kind === "Guard" || row.kind === "Task" || row.kind === "Sequence"
            || row.kind === "Error") {
            return row.actuals;
        }
        throw new Error("Expected an application");
    }

    argumentCount(id: TypeId): uint32 { return this.actuals(id).count; }

    argument(id: TypeId, position: uint32): TypeId {
        const actuals = this.actuals(id);
        if (!isUint32(position) || position >= actuals.count) invalidRange("Invalid type argument");
        return this.slots.at(actuals.start + position);
    }

    private alternatives(id: TypeId): TypeRange {
        const row = rowAt(this.rows, id.index());
        if (row.kind !== "Union") throw new Error("Expected union type");
        return row.alternatives;
    }

    alternativeCount(id: TypeId): uint32 { return this.alternatives(id).count; }

    alternative(id: TypeId, position: uint32): TypeId {
        const arms = this.alternatives(id);
        if (!isUint32(position) || position >= arms.count) invalidRange("Invalid alternative");
        return this.slots.at(arms.start + position);
    }

    union(this: mut<Types>, members: TypeList, reports: mut<Reports>, span: Span): TypeId | null {
        if (reports.stopped()) return null;
        if (members.count() < 2) throw new Error("Expected at least two union members");
        if (!reports.admitWork("alternatives", members.count(), span)) return null;
        let flat = new TypeList();
        for (let position: uint32 = 0; position < members.count(); position += 1) {
            const type = members.at(position);
            const kind = this.kind(type);
            if (kind === "Void") throw new Error("Void is not a value type");
            if (kind === "Union") {
                const arms = this.alternatives(type);
                if (!reports.admitWork("alternatives", arms.count, span)) return null;
                for (let index: uint32 = 0; index < arms.count; index += 1) {
                    flat.append(this.slots.at(arms.start + index));
                }
            } else if (kind !== "Never") flat.append(type);
        }
        if (flat.count() === 0) return this.primitive("Never");
        const count = flat.count();
        let width: uint32 = 1;
        while (width < count) {
            if (!reports.admitWork("ordering", count, span)) return null;
            width = nextMergeWidth(width, count);
        }
        const order = new OrderedPositions(flat.count(), (left, right) => {
            const first = flat.at(left).index();
            const second = flat.at(right).index();
            if (first === second) return 0;
            return first < second ? -1 : 1;
        });
        let unique = new TypeList();
        for (let index: uint32 = 0; index < order.count(); index += 1) {
            const type = flat.at(order.at(index));
            if (index === 0 || type.index() !== unique.at(unique.count() - 1).index()) unique.append(type);
        }
        return this.sortedUnion(unique);
    }

    joinCases(this: mut<Types>, storage: TypeId, first: TypeId, second: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
        if (first.index() === storage.index() || second.index() === storage.index()) return storage;
        if (first.index() === second.index()) return first;
        let inputs = new TypeList();
        inputs.append(first);
        inputs.append(second);
        return this.union(inputs, reports, site);
    }

    sortedUnion(this: mut<Types>, unique: TypeList): TypeId {
        if (unique.count() === 0) return this.primitive("Never");
        if (unique.count() === 1) return unique.at(0);
        const domain = this.internSequence(unique);
        const index = this.count();
        const known = this.unions.insert(domain, unique.count(), index);
        if (known !== null) return new TypeId(known);
        const range = this.retain(domain, unique);
        appendRow<TypeRow>(this.rows, new Union(range));
        return new TypeId(index);
    }
}
