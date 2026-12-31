/** [lld]
 * Owns: lexical assumptions on any normalized subject and the kind of each binder.
 * Create an immutable child scope for a declaration, trial, entry tuple or test edge.
 * Index by scope and subject, keeping a parent chain for lookup. Null is global.
 * A formal's own obligations belong to that fresh binder alone. Publish its
 * complete list once, only after the header prerequisites provide its terms.
 * A lexical scope can inherit the list but cannot add a caller obligation.
 * Publication cannot replace any subject that has already been registered.
 * Coalesce identical facts by predicate identity. Freeze at seal. Lookup reads a
 * sealed view and inherits the nearest parent view for an untouched subject.
 * Keep source occurrences outside identity. A sibling never sees these assumptions.
 * Discard failed trials. A value test extends only the stable place's flow evidence.
 * Remove the parameter maps shapes, sets, nonNull, sends, shares, copyRights and
 * plain, the operator index and parameter interface groups. Keep class declarations,
 * nominal rights and checked trust separate. No query requires kindVariable.
 * Replace kinds, entries and staticDomains with one recursively described domain.
 * Excludes: deciding satisfaction, collecting claims and determining value identity.
 * Represent a subject without local evidence by its TypeId itself. subjectOf(null, t) returns t. Do
 * not allocate a subject, intern a row, probe a parent or push a proof frame for this path. Only a
 * changed region needs a fact id. Skip the scope chain entirely for a scope-free concrete type.
 */

import type { Id } from "../../base/identity/id.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { List } from "../../platform/list.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import { design } from "../../design.js";
import type { HiddenStorage } from "../../source/facts.js";
import { type ThreadCapability, type TransferCapability } from "../../names/declarations/standard.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { type TypeId, type TypeRange } from "../rows/type-rows.js";
import { type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { PairIndex } from "../../base/identity/pair-index.js";

export class ThreadPromise {
    constructor(conditions: owned<PairIndex>) {
        design();
    }

    count(): uint32 {
        design();
    }
    parameter(index: uint32): uint32 {
        design();
    }
    capability(index: uint32): ThreadCapability {
        design();
    }
}

export class Scope implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly parent: ScopeId | null;

    constructor(owner: DeclarationId, parent: ScopeId | null) {
        design();
    }
}

export type ScopeId = Id<Scope>;

export class ScopedSubject implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly type: TypeId;

    constructor(scope: ScopeId, type: TypeId) {
        design();
    }
}

export type Subject = TypeId | ScopedSubject;
export type SubjectId = Id<Subject>;

export function subjectOf(scope: ScopeId | null, type: TypeId): Subject {
    design();
}

export function subjectType(subject: Subject): TypeId {
    design();
}

export function subjectScope(subject: Subject): ScopeId | null {
    design();
}

export class Assumption implements ImplicitlyCopyable {
    readonly predicate: TypeId;
    readonly site: NodeId;

    constructor(predicate: TypeId, site: NodeId) {
        design();
    }
}

export class ValueInput implements ImplicitlyCopyable {}
export class ConditionInput implements ImplicitlyCopyable {}

export class StaticInput implements ImplicitlyCopyable {
    readonly domain: TypeId;

    constructor(domain: TypeId) {
        design();
    }
}

export class ConstructorInput implements ImplicitlyCopyable {
    readonly entries: TypeRange;
    readonly result: ValueInput | ConditionInput;
    readonly promise: TypeId | null;

    constructor(entries: TypeRange, result: ValueInput | ConditionInput, promise: TypeId | null) {
        design();
    }
}

// [lld] The entry range holds fresh variables. Their domains are keyed by binder identity.
// Conditions on them live in their lexical scope, including references to outer parameters.
export type Domain = ValueInput | ConditionInput | StaticInput | ConstructorInput;

export class TypeBounds {
    constructor() {
        design();
    }

    identify(this: mut<TypeBounds>, subject: Subject): SubjectId {
        design();
    }

    subject(id: SubjectId): Subject {
        design();
    }

    /** [lld]
     * For equal types return the input whose scope contains the other.
     * An inner sealed view can add facts. It cannot remove inherited ones.
     */
    covering(left: SubjectId, right: SubjectId): SubjectId | null {
        design();
    }

    // [lld] Preserve common facts for alternatives, both sets for simultaneous
    // [lld] knowledge. Only a join of control flow for one place may also carry
    // [lld] a disjunction of what each edge established. Keep it local to this
    // [lld] occurrence for a read of the joined type or a surviving input type.
    // [lld] Different arguments to one inferred slot have no such disjunction.
    join(
        this: mut<TypeBounds>,
        left: SubjectId,
        right: SubjectId,
        type: TypeId,
        both: boolean,
        alternative: Assumption | null,
    ): SubjectId {
        design();
    }

    // The parent must already be sealed, including the global region at the root.
    // A child's inherited views can then be materialized once, on first extension.
    enter(this: mut<TypeBounds>, scope: Scope): ScopeId {
        design();
    }

    // [lld] Publish one fresh formal with all its unconditional facts. Keep the first site of each.
    publish(this: mut<TypeBounds>, formal: TypeId, facts: owned<List<Assumption>>): void {
        design();
    }

    // [lld] A repeated normalized predicate contributes one fact, with its first site.
    assume(this: mut<TypeBounds>, subject: Subject, fact: Assumption): void {
        design();
    }

    seal(this: mut<TypeBounds>, scope: ScopeId | null): void {
        design();
    }

    conditions(subject: Subject): borrow<List<Assumption>, this> {
        design();
    }

    declareDomain(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, domain: Domain): void {
        design();
    }

    // Install the normalized result promise once the entire tuple has domains.
    declarePromise(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, predicate: TypeId): void {
        design();
    }

    domain(owner: DeclarationId, position: uint32): Domain {
        design();
    }

    declarePlain(this: mut<TypeBounds>, owner: DeclarationId): void {
        design();
    }

    plainClass(owner: DeclarationId): boolean {
        design();
    }

    declareTransfer(this: mut<TypeBounds>, owner: DeclarationId, capability: TransferCapability): void {
        design();
    }

    declareStorage(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, storage: HiddenStorage): boolean {
        design();
    }

    storage(owner: DeclarationId, slot: uint32): HiddenStorage | null {
        design();
    }

    sameStorage(left: DeclarationId, right: DeclarationId, slot: uint32): boolean {
        design();
    }

    expectDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32): void {
        design();
    }
    hasDefault(owner: DeclarationId, slot: uint32): boolean {
        design();
    }

    declareDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, type: TypeId): void {
        design();
    }

    defaultType(owner: DeclarationId, slot: uint32): TypeId | null {
        design();
    }

    excludeSuspension(this: mut<TypeBounds>, owner: DeclarationId): void {
        design();
    }

    excludesSuspension(owner: DeclarationId): boolean {
        design();
    }

    confine(this: mut<TypeBounds>, owner: DeclarationId): void {
        design();
    }

    threadBoundClass(owner: DeclarationId): boolean {
        design();
    }

    stateThread(this: mut<TypeBounds>, owner: DeclarationId, capability: ThreadCapability): void {
        design();
    }

    statesThread(owner: DeclarationId, capability: ThreadCapability): boolean {
        design();
    }

    trust(
        this: mut<TypeBounds>,
        owner: DeclarationId,
        capability: ThreadCapability,
        conditions: owned<PairIndex>,
    ): void {
        design();
    }

    promise(owner: DeclarationId | null, capability: ThreadCapability): borrow<ThreadPromise | null, this> {
        design();
    }

    nominal(owner: DeclarationId): TransferCapability | null {
        design();
    }
}
