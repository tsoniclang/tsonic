/** [lld]
 * Data and work: Type cases, interned row, typed ids, argument ranges, access and partition
 * Excludes: constructing a second identity from an ordinal
 * Use the same argument and Application rows for all four kinds. A predicate variable
 * or application uses its declared result kind. A Claim is an interface application.
 * Each term of Together or Either is a condition. An Equal keeps its type role even
 * when substitution yields an interface, stored union or record. No proof is a TypeId.
 * Represent a selected check by StaticCalculation with SelectedCall,
 * the ordered operand range and boolean domain. Types in that range
 * denote the subjects of type queries. A type operand and a scalar
 * term of that type have distinct rows. Static inputs carry their typed
 * terms, including conversions. Distinguish the input roles through
 * their existing kinds. Never turn a check into a Predicate or Claim.
 */

import type { NumericConversion, NumericOperation } from "../domains/operators.js";
import type { CoreDeclaration, CoreId } from "../../names/declarations/core.js";
import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Library, ThreadCapability } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import { type owned, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { Kind } from "../domains/domains.js";
import { mutableMode, readMode, type ResultBindingId, type ResultMode, valueMode } from "./origins.js";
import type { RecordNames } from "../domains/steps.js";

export type TypeId = Id<TypeRow>;
export type TypeList = IdList<TypeRow>;

export function sameTypeId(left: TypeId | null, right: TypeId | null): boolean {
    design();
}

export class PassingMode implements ImplicitlyCopyable {
    private readonly access: ResultMode;

    constructor(access: ResultMode) {
        this.access = access;
    }
    read(): boolean {
        design();
    }
    mutable(): boolean {
        design();
    }
    owned(): boolean {
        design();
    }
    same(other: PassingMode): boolean {
        design();
    }
    local(): ResultMode {
        design();
    }
}

export const readPassing = new PassingMode(readMode);
export const mutablePassing = new PassingMode(mutableMode);
export const ownedPassing = new PassingMode(valueMode);

export class ParameterList {
    constructor() {
        design();
    }

    clear(this: mut<ParameterList>): void {
        design();
    }

    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void {
        design();
    }

    types(): borrow<TypeList> {
        design();
    }
    access(position: uint32): PassingMode {
        design();
    }
}

export class Partition implements ImplicitlyCopyable {
    readonly matched: TypeId;
    readonly remaining: TypeId;

    constructor(matched: TypeId, remaining: TypeId) {
        design();
    }
}

/** [lld] A nonempty interned range. Its first position identifies the whole ordered list. */
export class Quotes implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly firstSite: uint32;
    constructor(first: uint32, count: uint32, firstSite: uint32) {
        design();
    }
}

/** [lld] One application of a checked union alias, preserving declared argument order. */
export class AliasUse implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly template: TypeId;
    readonly actuals: TypeRange;
    constructor(declaration: DeclarationId, template: TypeId, actuals: TypeRange) {
        design();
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
        design();
    }
}

export class Passing implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly hasMutable: boolean;
    readonly hasOwned: boolean;

    constructor(start: uint32, hasMutable: boolean, hasOwned: boolean) {
        design();
    }
}

export class Signature implements ImplicitlyCopyable {
    readonly inputs: TypeRange;
    readonly passing: Passing;
    readonly result: TypeId;
    readonly binding: ResultBindingId;

    constructor(inputs: TypeRange, passing: Passing, result: TypeId, binding: ResultBindingId) {
        design();
    }
}

export class Primitive implements ImplicitlyCopyable {
    readonly domain: Kind;

    constructor(domain: Kind) {
        design();
    }
}

export class Wildcard implements ImplicitlyCopyable {}

export class SelfType implements ImplicitlyCopyable {
    readonly owner: DeclarationId;

    constructor(owner: DeclarationId) {
        design();
    }
}

export class Variable implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly position: uint32;
    readonly asked: boolean;

    constructor(declaration: DeclarationId, position: uint32, asked: boolean) {
        design();
    }
}

// [lld] Conditions occupy argument positions but never a storage position.
export class Equal implements ImplicitlyCopyable {
    readonly expected: TypeId;

    constructor(expected: TypeId) {
        design();
    }
}

export class Claim implements ImplicitlyCopyable {
    readonly contract: TypeId;

    constructor(contract: TypeId) {
        design();
    }
}

export class Fields implements ImplicitlyCopyable {
    readonly record: TypeId;

    constructor(record: TypeId) {
        design();
    }
}

// [lld] Retain the resolved declaration. Its id keys identity. Its meaning supplies the storage law
// without re-reading names or constructing a second catalog in the type store.
export class Capability implements ImplicitlyCopyable {
    readonly declaration: CoreDeclaration;

    constructor(declaration: CoreDeclaration) {
        design();
    }
}

export class Together implements ImplicitlyCopyable {
    readonly terms: TypeRange;

    constructor(terms: TypeRange) {
        design();
    }
}

export class Either implements ImplicitlyCopyable {
    readonly terms: TypeRange;

    constructor(terms: TypeRange) {
        design();
    }
}

/** [lld] Membership of the exact underlying scalar in a finite set.
 * This is a condition on a type. It does not assert equality to a member.
 */
export class BaseSet implements ImplicitlyCopyable {
    /** [lld] Canonical primitive members after expanding aliases. */
    readonly members: TypeRange;

    constructor(members: TypeRange) {
        design();
    }
}

export type Predicate = Equal | Claim | Fields | Capability | BaseSet | Together | Either;

/** [lld] Result of reading the base of an open subject. Traverse subject
 * as the single child. A closed projection is always a primitive id.
 */
export class BaseProjection implements ImplicitlyCopyable {
    /** [lld] The type being read, distinct for independent parameter binders. */
    readonly subject: TypeId;

    constructor(subject: TypeId) {
        design();
    }
}

// Index into the remaining entries of the enclosing constructor. Depth zero
// names the nearest binder. This is never a declaration or an inference variable.
export class BoundEntry implements ImplicitlyCopyable {
    readonly depth: uint32;
    readonly position: uint32;

    constructor(depth: uint32, position: uint32) {
        design();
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
        design();
    }
}

// [lld] Reserve one identity per ordered set of equations, even when its
// [lld] declaration encloses another conditional. The inputs are the formal
// [lld] variables in lexical order. This head is internal to Application.
export class EquationHead implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly inputs: TypeRange;

    constructor(declaration: DeclarationId, inputs: TypeRange) {
        design();
    }
}

export class Application implements ImplicitlyCopyable {
    readonly head: TypeId;
    readonly actuals: TypeRange;

    constructor(head: TypeId, actuals: TypeRange) {
        design();
    }
}

// [lld] Keep the selected declaration, its enclosing specialization and its actuals.
// The self term is null on a free call. Operands include captures in binding order.
export class SelectedCall implements ImplicitlyCopyable {
    readonly target: DeclarationId;
    readonly self: TypeId | null;
    readonly actuals: TypeRange;

    // [lld] A call has no selection. A constant has an empty suffix or its
    // [lld] ordered field names. Equal paths at different sites share a term.
    readonly selection: string | null;
    constructor(target: DeclarationId, self: TypeId | null, actuals: TypeRange, selection: owned<string | null>) {
        design();
    }
}

// [lld] Comparisons, boolean control, text joins and record selections
// [lld] have their own operation. A field is identified by its name.
// [lld] The ordered typed operands distinguish the input domains. Branch
// [lld] identity includes both arms without demanding an unchosen arm.
export class ScalarForm implements ImplicitlyCopyable {
    readonly label: string;
    constructor(label: owned<string>) {
        design();
    }
}

export type CalculationOp = SelectedCall | ScalarForm | NumericOperation | NumericConversion | CoreId;

// [lld] The canonical operation includes the selected declaration or primitive,
// arithmetic policy, conversions and parameterized receiver. No request position.
export class StaticCalculation implements ImplicitlyCopyable {
    readonly operation: CalculationOp;
    readonly operands: TypeRange;
    readonly domain: TypeId;

    constructor(operation: CalculationOp, operands: TypeRange, domain: TypeId) {
        design();
    }
}

export class StaticValue implements ImplicitlyCopyable {
    readonly domain: TypeId;
    readonly payload: NumericBits | string;

    constructor(domain: TypeId, payload: NumericBits | string) {
        design();
    }
}

/** [lld] A value of kindRefined. The ordered input range uses the base TypeId
 * at every position of the one unnamed input. All other rows are static
 * terms, even when their domain is the base. This is a call pattern. It
 * requests no calculation of its own. Traverse base as the single child,
 * inputs as the range and the selection as for any SelectedCall.
 */
export class Refinement implements ImplicitlyCopyable {
    /** [lld] Exact scalar type before the checked conversion. */
    readonly base: TypeId;
    /** [lld] Selected predicate including its receiver and generic arguments. */
    readonly call: SelectedCall;
    /** [lld] Ordered static terms and the occurrences of the unnamed input. */
    readonly inputs: TypeRange;

    constructor(base: TypeId, call: SelectedCall, inputs: TypeRange) {
        design();
    }
}

export class ClassType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;
    readonly fixed: boolean;

    constructor(declaration: DeclarationId, actuals: TypeRange, fixed: boolean) {
        design();
    }
}

export class InterfaceType implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly actuals: TypeRange;

    constructor(declaration: DeclarationId, actuals: TypeRange) {
        design();
    }
}

export class LibraryType implements ImplicitlyCopyable {
    readonly family: Library;
    readonly actuals: TypeRange;

    constructor(family: Library, actuals: TypeRange) {
        design();
    }
}

export class UnionType implements ImplicitlyCopyable {
    readonly alternatives: TypeRange;

    constructor(alternatives: TypeRange) {
        design();
    }
}

export class RecordType implements ImplicitlyCopyable {
    readonly names: RecordNames;
    readonly fields: TypeRange;

    constructor(names: RecordNames, fields: TypeRange) {
        design();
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

/** [lld] Row traversal belongs to this module. The ordered range excludes the single child
 * (result, head, template, predicate operand or selected receiver) and selected call actuals.
 * Bound entries contribute no free declaration variables. A constructor inherits the openness of its template.
 */
export function children(shape: Type): TypeRange | null {
    design();
}

export function singleChild(shape: Type): TypeId | null {
    design();
}

export function conditionTerms(condition: Together | Either): TypeRange {
    design();
}

export class ValueContract implements ImplicitlyCopyable {
    readonly base: TypeId;
    readonly sends: boolean;
    readonly shares: boolean;
    readonly once: boolean;

    constructor(base: TypeId, sends: boolean, shares: boolean, once: boolean) {
        design();
    }

    key(): uint32 {
        design();
    }
}

export class Contracts {
    constructor() {
        design();
    }

    any(): boolean {
        design();
    }

    /** [lld] Look up a formed value with the requested Send, Share and
     * once guarantees. Combine them with any existing guarantees on the
     * value using the same identity as formation. Do not intern on a miss. */
    existing(row: TypeRow, type: TypeId, contract: ValueContract): TypeId | null {
        design();
    }

    qualify(
        this: mut<Contracts>,
        rows: mut<Arena<TypeRow>>,
        type: TypeId,
        sends: boolean,
        shares: boolean,
        once: boolean,
    ): TypeId {
        design();
    }
}

export class TypeRow implements ImplicitlyCopyable {
    readonly shape: Type;
    readonly open: boolean;
    readonly patterned: boolean;

    readonly contract: ValueContract | null;

    constructor(shape: owned<Type>, open: boolean, patterned: boolean, contract: ValueContract | null) {
        design();
    }

    once(): boolean {
        design();
    }

    qualified(capability: ThreadCapability): boolean {
        design();
    }

    kind(): Kind {
        design();
    }
}
