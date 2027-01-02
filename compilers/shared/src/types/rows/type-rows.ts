import type { NumericConversion, NumericOperation } from "../domains/operators.js";
import type { CoreDeclaration, CoreId } from "../../names/declarations/core.js";
import type { Arena } from "../../base/identity/arena.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Library, ThreadCapability } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import {
    move,
    type owned,
    is,
    type ImplicitlyCopyable,
    type borrow,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, rowAt, type List } from "../../platform/list.js";
import {
    Kind,
    kindApplication,
    kindCallable,
    kindCondition,
    kindInterface,
    kindNominal,
    kindSelf,
    kindStaticValue,
    kindRecord,
    kindTypeConstructor,
    kindUnion,
    kindBoundEntry,
    kindRefined,
    kindBaseProjection,
    kindVariable,
    kindWildcard,
} from "../domains/domains.js";
import { mutableMode, readMode, type ResultBindingId, type ResultMode, valueMode } from "./origins.js";
import type { RecordNames } from "../domains/steps.js";

export type TypeId = Id<TypeRow>;
export type TypeList = IdList<TypeRow>;

export function sameTypeId(left: TypeId | null, right: TypeId | null): boolean {
    return left === null ? right === null : right !== null && left.same(right);
}

export class PassingMode implements ImplicitlyCopyable {
    private readonly access: ResultMode;

    constructor(access: ResultMode) {
        this.access = access;
    }
    read(): boolean {
        return this.access.read();
    }
    mutable(): boolean {
        return this.access.mutable();
    }
    owned(): boolean {
        return this.access.value();
    }
    same(other: PassingMode): boolean {
        return this.access.same(other.access);
    }
    local(): ResultMode {
        return this.access;
    }
}

export const readPassing = new PassingMode(readMode);
export const mutablePassing = new PassingMode(mutableMode);
export const ownedPassing = new PassingMode(valueMode);

export class ParameterList {
    private inputs: TypeList;
    private modes: List<PassingMode>;

    constructor() {
        this.inputs = new IdList<TypeRow>();
        this.modes = createList<PassingMode>();
    }

    clear(this: mut<ParameterList>): void {
        this.inputs.clear();
        this.modes = createList<PassingMode>();
    }

    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void {
        this.inputs.append(type);
        appendRow(this.modes, access);
    }

    types(): borrow<TypeList> {
        return this.inputs;
    }
    access(position: uint32): PassingMode {
        return rowAt(this.modes, position);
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

// An interned nonempty sequence of trees or forwarded inputs.
export class Quotes implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly firstSite: uint32;
    constructor(first: uint32, count: uint32, firstSite: uint32) {
        this.firstSite = firstSite;
        this.first = first;
        this.count = count;
    }
}

export class AliasUse implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly template: TypeId;
    readonly actuals: TypeRange;
    constructor(declaration: DeclarationId, template: TypeId, actuals: TypeRange) {
        this.declaration = declaration;
        this.template = template;
        this.actuals = actuals;
    }
}

export class TypeRange implements ImplicitlyCopyable {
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

export const noArguments = new TypeRange(0, 0, 0, false, false);

export class Input implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: PassingMode;

    constructor(type: TypeId, access: PassingMode) {
        this.type = type;
        this.access = access;
    }
}

export class Passing implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly hasMutable: boolean;
    readonly hasOwned: boolean;

    constructor(start: uint32, hasMutable: boolean, hasOwned: boolean) {
        this.start = start;
        this.hasMutable = hasMutable;
        this.hasOwned = hasOwned;
    }
}

export class Signature implements ImplicitlyCopyable {
    readonly inputs: TypeRange;
    readonly passing: Passing;
    readonly result: TypeId;
    readonly binding: ResultBindingId;

    constructor(inputs: TypeRange, passing: Passing, result: TypeId, binding: ResultBindingId) {
        this.inputs = inputs;
        this.passing = passing;
        this.result = result;
        this.binding = binding;
    }
}

export class Primitive implements ImplicitlyCopyable {
    readonly domain: Kind;

    constructor(domain: Kind) {
        this.domain = domain;
    }
}

export class Wildcard implements ImplicitlyCopyable {}

export class SelfType implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        this.owner = owner;
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly position: uint32;
    // Whether it is what a call has not found yet. In the body of its declaration the parameter itself is a known type.
    readonly asked: boolean;

    constructor(declaration: DeclarationId, position: uint32, asked: boolean) {
        this.declaration = declaration;
        this.position = position;
        this.asked = asked;
    }
}

// Conditions occupy argument positions but never a storage position.
export class Equal implements ImplicitlyCopyable {
    readonly expected: TypeId;

    constructor(expected: TypeId) {
        this.expected = expected;
    }
}

export class Claim implements ImplicitlyCopyable {
    readonly contract: TypeId;

    constructor(contract: TypeId) {
        this.contract = contract;
    }
}

export class Fields implements ImplicitlyCopyable {
    readonly record: TypeId;

    constructor(record: TypeId) {
        this.record = record;
    }
}

// Retain the resolved declaration. Its id keys identity. Its meaning supplies the storage law
// without re-reading names or constructing a second catalog in the type store.
export class Capability implements ImplicitlyCopyable {
    readonly declaration: CoreDeclaration;

    constructor(declaration: CoreDeclaration) {
        this.declaration = declaration;
    }
}

export class Together implements ImplicitlyCopyable {
    readonly terms: TypeRange;

    constructor(terms: TypeRange) {
        this.terms = terms;
    }
}

export class Either implements ImplicitlyCopyable {
    readonly terms: TypeRange;

    constructor(terms: TypeRange) {
        this.terms = terms;
    }
}

export class BaseSet implements ImplicitlyCopyable {
    readonly members: TypeRange;

    constructor(members: TypeRange) {
        this.members = members;
    }
}

export type Predicate = Equal | Claim | Fields | Capability | BaseSet | Together | Either;

export class BaseProjection implements ImplicitlyCopyable {
    readonly subject: TypeId;

    constructor(subject: TypeId) {
        this.subject = subject;
    }
}

// Index into the remaining entries of the enclosing constructor. Depth zero
// names the nearest binder. This is never a declaration or an inference variable.
export class BoundEntry implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly position: uint32;

    constructor(depth: uint32, position: uint32) {
        this.depth = depth;
        this.position = position;
    }
}

// Entries identify the formal domains, in hole order. Only BoundEntry
// occurrences in the template refer to them. A Variable of this same
// declaration in a fixed argument is still a free variable.
export class ConstructorType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly entries: TypeRange;
    readonly template: TypeId;

    constructor(declaration: DeclarationId, entries: TypeRange, template: TypeId) {
        this.declaration = declaration;
        this.entries = entries;
        this.template = template;
    }
}

export class EquationHead implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly inputs: TypeRange;

    constructor(declaration: DeclarationId, inputs: TypeRange) {
        this.declaration = declaration;
        this.inputs = inputs;
    }
}

export class Application implements ImplicitlyCopyable {
    readonly head: TypeId;
    readonly actuals: TypeRange;

    constructor(head: TypeId, actuals: TypeRange) {
        this.head = head;
        this.actuals = actuals;
    }
}

// Keep the selected declaration, its enclosing specialization and its actuals.
// The self term is null on a free call. Operands include captures in binding order.
export class SelectedCall implements ImplicitlyCopyable {
    readonly target: DeclarationId;
    readonly self: TypeId | null;
    readonly actuals: TypeRange;

    readonly selection: string | null;
    constructor(target: DeclarationId, self: TypeId | null, actuals: TypeRange, selection: owned<string | null>) {
        this.selection = selection;
        this.target = target;
        this.self = self;
        this.actuals = actuals;
    }
}

// Comparisons, boolean control, text joins and record selections
// have their own operation. A field is identified by its name.
// The ordered typed operands distinguish the input domains. Branch
// identity includes both arms without demanding an unchosen arm.
export class ScalarForm implements ImplicitlyCopyable {
    readonly label: string;
    constructor(label: owned<string>) {
        this.label = label;
    }
}

export type CalculationOp = SelectedCall | ScalarForm | NumericOperation | NumericConversion | CoreId;

// The canonical operation includes the selected declaration or primitive,
// arithmetic policy, conversions and parameterized receiver. No request position.
export class StaticCalculation implements ImplicitlyCopyable {
    readonly operation: CalculationOp;
    readonly operands: TypeRange;
    readonly domain: TypeId;

    constructor(operation: CalculationOp, operands: TypeRange, domain: TypeId) {
        this.operation = operation;
        this.operands = operands;
        this.domain = domain;
    }
}

export class StaticValue implements ImplicitlyCopyable {
    readonly domain: TypeId;
    readonly payload: NumericBits | string;

    constructor(domain: TypeId, payload: NumericBits | string) {
        this.domain = domain;
        this.payload = payload;
    }
}

export class Refinement implements ImplicitlyCopyable {
    readonly base: TypeId;
    readonly call: SelectedCall;
    readonly inputs: TypeRange;

    constructor(base: TypeId, call: SelectedCall, inputs: TypeRange) {
        this.base = base;
        this.call = call;
        this.inputs = inputs;
    }
}

export class ClassType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;
    readonly fixed: boolean;

    constructor(declaration: DeclarationId, actuals: TypeRange, fixed: boolean) {
        this.declaration = declaration;
        this.actuals = actuals;
        this.fixed = fixed;
    }
}

export class InterfaceType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;

    constructor(declaration: DeclarationId, actuals: TypeRange) {
        this.declaration = declaration;
        this.actuals = actuals;
    }
}

export class LibraryType implements ImplicitlyCopyable {
    readonly family: Library;
    readonly actuals: TypeRange;

    constructor(family: Library, actuals: TypeRange) {
        this.family = family;
        this.actuals = actuals;
    }
}

export class UnionType implements ImplicitlyCopyable {
    readonly alternatives: TypeRange;

    constructor(alternatives: TypeRange) {
        this.alternatives = alternatives;
    }
}

// The types of the fields stand in the order of the names.
export class RecordType implements ImplicitlyCopyable {
    readonly names: RecordNames;
    readonly fields: TypeRange;

    constructor(names: RecordNames, fields: TypeRange) {
        this.names = names;
        this.fields = fields;
    }
}

export type Type =
    | Primitive
    | Predicate
    | Wildcard
    | SelfType
    | Variable
    | BoundEntry
    | ConstructorType
    | StaticValue
    | StaticCalculation
    | Refinement
    | BaseProjection
    | ClassType
    | InterfaceType
    | LibraryType
    | Application
    | EquationHead
    | Signature
    | UnionType
    | RecordType;

// The types that a type is made of. The result of a function type is not one of them.
export function children(shape: Type): TypeRange | null {
    if (is<Refinement>(shape)) {
        return shape.inputs;
    }
    if (is<BaseSet>(shape)) {
        return shape.members;
    }
    if (is<Together | Either>(shape)) {
        return conditionTerms(shape);
    }
    if (is<StaticCalculation>(shape)) {
        return shape.operands;
    }
    if (is<Signature>(shape)) {
        return shape.inputs;
    }
    if (is<UnionType>(shape)) {
        return shape.alternatives;
    }
    if (is<Application>(shape)) {
        return shape.actuals;
    }
    if (is<LibraryType>(shape)) {
        return shape.actuals;
    }
    if (is<InterfaceType>(shape)) {
        return shape.actuals;
    }
    if (is<ClassType>(shape)) {
        return shape.actuals;
    }
    if (is<RecordType>(shape)) {
        return shape.fields;
    }
    return null;
}

export function singleChild(shape: Type): TypeId | null {
    if (is<BaseProjection>(shape)) {
        return shape.subject;
    }
    if (is<Refinement>(shape)) {
        return shape.call.self;
    }
    if (is<Signature>(shape)) {
        return shape.result;
    }
    if (is<Application>(shape)) {
        return shape.head;
    }
    if (is<Equal>(shape)) {
        return shape.expected;
    }
    if (is<Claim>(shape)) {
        return shape.contract;
    }
    if (is<Fields>(shape)) {
        return shape.record;
    }
    if (is<ConstructorType>(shape)) {
        return shape.template;
    }
    if (is<StaticCalculation>(shape) && is<SelectedCall>(shape.operation)) {
        return shape.operation.self;
    }
    return null;
}

export function conditionTerms(condition: Together | Either): TypeRange {
    if (is<Together>(condition)) {
        return condition.terms;
    }
    return condition.terms;
}

// The same callable or interface with an explicit set of guarantees.
export class ValueContract implements ImplicitlyCopyable {
    readonly base: TypeId;
    readonly sends: boolean;
    readonly shares: boolean;
    readonly once: boolean;

    constructor(base: TypeId, sends: boolean, shares: boolean, once: boolean) {
        this.base = base;
        this.sends = sends;
        this.shares = shares;
        this.once = once;
    }

    key(): uint32 {
        const send: uint32 = this.sends ? 1 : 0;
        const share: uint32 = this.shares ? 2 : 0;
        const consuming: uint32 = this.once ? 4 : 0;
        return send + share + consuming;
    }
}

export class Contracts {
    private entries: PairIndex;

    constructor() {
        this.entries = new PairIndex();
    }

    any(): boolean {
        return this.entries.count() !== 0;
    }

    private combined(row: TypeRow, type: TypeId, sends: boolean, shares: boolean, once: boolean): ValueContract {
        const previous = row.contract;
        const base = previous === null ? type : previous.base;
        return new ValueContract(
            base,
            sends || (previous !== null && previous.sends),
            shares || (previous !== null && previous.shares),
            once || (previous !== null && previous.once),
        );
    }

    existing(row: TypeRow, type: TypeId, contract: ValueContract): TypeId | null {
        const identity = this.combined(row, type, contract.sends, contract.shares, contract.once);
        const known = this.entries.lookup(identity.base.position, identity.key());
        return known === null ? null : new Id<TypeRow>(known);
    }

    qualify(
        this: mut<Contracts>,
        rows: mut<Arena<TypeRow>>,
        type: TypeId,
        sends: boolean,
        shares: boolean,
        once: boolean,
    ): TypeId {
        const contract = this.combined(rows.at(type), type, sends, shares, once);
        const base = contract.base;
        if (contract.key() === 0) {
            return base;
        }
        const known = this.entries.insert(base.position, contract.key(), rows.count());
        if (known !== null) {
            return new Id<TypeRow>(known);
        }
        const row: TypeRow = rows.at(base);
        return rows.add(new TypeRow(row.shape, row.open, row.patterned, contract));
    }
}

// The union owns its payload. Open variables and wildcard patterns are independent facts.
export class TypeRow implements ImplicitlyCopyable {
    readonly shape: Type;
    readonly open: boolean;
    readonly patterned: boolean;

    readonly contract: ValueContract | null;

    constructor(shape: owned<Type>, open: boolean, patterned: boolean, contract: ValueContract | null) {
        this.contract = contract;
        this.shape = move(shape);
        this.open = open;
        this.patterned = patterned;
    }

    once(): boolean {
        return this.contract !== null && this.contract.once;
    }

    qualified(capability: ThreadCapability): boolean {
        const contract = this.contract;
        return contract !== null && (capability.send ? contract.sends : contract.shares);
    }

    kind(): Kind {
        const shape: borrow<Type> = this.shape;
        if (is<Primitive>(shape)) {
            return shape.domain;
        }
        if (is<Wildcard>(shape)) {
            return kindWildcard;
        }
        if (is<SelfType>(shape)) {
            return kindSelf;
        }
        if (is<BoundEntry>(shape)) {
            return kindBoundEntry;
        }
        if (is<Variable>(shape)) {
            return kindVariable;
        }
        if (is<ConstructorType | EquationHead>(shape)) {
            return kindTypeConstructor;
        }
        if (is<Refinement>(shape)) {
            return kindRefined;
        }
        if (is<BaseProjection>(shape)) {
            return kindBaseProjection;
        }
        if (is<StaticValue | StaticCalculation>(shape)) {
            return kindStaticValue;
        }
        if (is<ClassType>(shape)) {
            return kindNominal;
        }
        if (is<InterfaceType>(shape)) {
            return kindInterface;
        }
        if (is<LibraryType>(shape)) {
            return new Kind(shape.family);
        }
        if (is<Application>(shape)) {
            return kindApplication;
        }
        if (is<Signature>(shape)) {
            return kindCallable;
        }
        if (is<RecordType>(shape)) {
            return kindRecord;
        }
        return is<UnionType>(shape) ? kindUnion : kindCondition;
    }
}
