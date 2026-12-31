import type { NodeId } from "../../syntax/nodes/node.js";
import type { HiddenStorage } from "../../source/facts.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { appendRow, createList, editRow, replaceRow, rowAt, rowCount, type List } from "../../platform/list.js";
import {
    sendable,
    shareable,
    type ThreadCapability,
    type TransferCapability,
} from "../../names/declarations/standard.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { TypeId, TypeRange, TypeRow } from "../rows/type-rows.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";

export class ThreadPromise {
    private readonly conditions: PairIndex;

    constructor(conditions: owned<PairIndex>) {
        this.conditions = move(conditions);
    }

    count(): uint32 {
        return this.conditions.count();
    }
    parameter(index: uint32): uint32 {
        return this.conditions.leftAt(index);
    }
    capability(index: uint32): ThreadCapability {
        return this.conditions.rightAt(index) === 1 ? sendable : shareable;
    }
}

export class Scope implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly parent: ScopeId | null;

    constructor(owner: DeclarationId, parent: ScopeId | null) {
        this.owner = owner;
        this.parent = parent;
    }
}

export type ScopeId = Id<Scope>;

export class ScopedSubject implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly type: TypeId;

    constructor(scope: ScopeId, type: TypeId) {
        this.scope = scope;
        this.type = type;
    }
}

export type Subject = TypeId | ScopedSubject;
export type SubjectId = Id<Subject>;

export function subjectOf(scope: ScopeId | null, type: TypeId): Subject {
    return scope === null ? type : new ScopedSubject(scope, type);
}

export function subjectScope(subject: Subject): ScopeId | null {
    return is<ScopedSubject>(subject) ? subject.scope : null;
}

export function subjectType(subject: Subject): TypeId {
    return is<ScopedSubject>(subject) ? subject.type : subject;
}

export class Assumption implements ImplicitlyCopyable {
    readonly predicate: TypeId;
    readonly site: NodeId;

    constructor(predicate: TypeId, site: NodeId) {
        this.predicate = predicate;
        this.site = site;
    }
}

export class ValueInput implements ImplicitlyCopyable {}
export class ConditionInput implements ImplicitlyCopyable {}

export class StaticInput implements ImplicitlyCopyable {
    readonly domain: TypeId;

    constructor(domain: TypeId) {
        this.domain = domain;
    }
}

export class ConstructorInput implements ImplicitlyCopyable {
    readonly entries: TypeRange;
    readonly result: ValueInput | ConditionInput;
    readonly promise: TypeId | null;

    constructor(entries: TypeRange, result: ValueInput | ConditionInput, promise: TypeId | null) {
        this.entries = entries;
        this.result = result;
        this.promise = promise;
    }
}

// The entry range holds fresh variables. Their domains are keyed by binder identity.
// Conditions on them live in their lexical scope, including references to outer parameters.
export type Domain = ValueInput | ConditionInput | StaticInput | ConstructorInput;

const valueInput = new ValueInput();

function region(scope: ScopeId | null): uint32 {
    return scope === null ? 0 : scope.position + 1;
}

class Evidence {
    readonly subject: Subject;
    facts: List<Assumption>;

    constructor(subject: Subject) {
        this.subject = subject;
        this.facts = createList<Assumption>();
    }
}

export class TypeBounds {
    private scopes: List<Scope>;
    private sealed: PairIndex;
    private subjects: PairIndex;
    private entries: List<Evidence>;
    private readonly empty: List<Assumption>;
    private binders: PairIndex;
    private domains: List<Domain>;
    private plainClasses: PairIndex;
    private nominalClasses: PairIndex;
    private claims: List<TransferCapability>;
    private readonly absent: null;
    private storageSlots: PairIndex;
    private storageFacts: List<HiddenStorage>;
    private exclusions: PairIndex;
    private confined: PairIndex;
    private stated: PairIndex;
    private trusted: PairIndex;
    private promises: List<ThreadPromise>;
    private defaulted: PairIndex;
    private defaults: PairIndex;

    constructor() {
        this.scopes = createList<Scope>();
        this.sealed = new PairIndex();
        this.subjects = new PairIndex();
        this.entries = createList<Evidence>();
        this.empty = createList<Assumption>();
        this.binders = new PairIndex();
        this.domains = createList<Domain>();
        this.plainClasses = new PairIndex();
        this.nominalClasses = new PairIndex();
        this.claims = createList<TransferCapability>();
        this.absent = null;
        this.storageSlots = new PairIndex();
        this.storageFacts = createList<HiddenStorage>();
        this.exclusions = new PairIndex();
        this.confined = new PairIndex();
        this.stated = new PairIndex();
        this.trusted = new PairIndex();
        this.promises = createList<ThreadPromise>();
        this.defaulted = new PairIndex();
        this.defaults = new PairIndex();
    }

    identify(this: mut<TypeBounds>, subject: Subject): SubjectId {
        const scope = subjectScope(subject);
        const type = subjectType(subject);
        const next = rowCount(this.entries);
        const prior = this.subjects.insert(region(scope), type.position, next);
        if (prior === null) {
            appendRow(this.entries, new Evidence(subject));
        }
        return new Id<Subject>(prior ?? next);
    }

    subject(id: SubjectId): Subject {
        return rowAt(this.entries, id.position).subject;
    }

    // A scope is always allocated after its parent. Follow the newer
    // side until the two paths reach the same lexical environment.
    private common(left: ScopeId | null, right: ScopeId | null): ScopeId | null {
        let first = left;
        let second = right;
        while (first !== null && second !== null) {
            if (first.same(second)) {
                return first;
            }
            if (first.position > second.position) {
                first = rowAt(this.scopes, first.position).parent;
            } else {
                second = rowAt(this.scopes, second.position).parent;
            }
        }
        return null;
    }

    covering(left: SubjectId, right: SubjectId): SubjectId | null {
        const a = this.subject(left);
        const b = this.subject(right);
        if (!subjectType(a).same(subjectType(b))) {
            return null;
        }
        const first = subjectScope(a);
        const second = subjectScope(b);
        const parent = region(this.common(first, second));
        if (region(first) === parent) {
            return left;
        }
        return region(second) === parent ? right : null;
    }

    join(
        this: mut<TypeBounds>,
        left: SubjectId,
        right: SubjectId,
        type: TypeId,
        both: boolean,
        alternative: Assumption | null,
    ): SubjectId {
        const a = this.subject(left);
        const b = this.subject(right);
        const first = subjectScope(a);
        const second = subjectScope(b);
        const parent = this.common(first, second);
        const owner = first ?? second;
        const base = subjectOf(parent, type);
        if (
            owner === null ||
            (region(first) === region(second) && subjectType(a).same(type) && subjectType(b).same(type))
        ) {
            return this.identify(base);
        }
        let available = new PairIndex();
        let retained = createList<Assumption>();
        const existing = this.conditions(base);
        for (let i: uint32 = 0; i < rowCount(existing); i += 1) {
            available.insert(rowAt(existing, i).predicate.position, 0, 0);
        }
        const rightFacts = this.conditions(b);
        for (let i: uint32 = 0; i < rowCount(rightFacts); i += 1) {
            const fact: Assumption = rowAt(rightFacts, i);
            if (both) {
                if (available.insert(fact.predicate.position, 0, 0) === null) {
                    appendRow(retained, fact);
                }
            } else {
                available.insert(fact.predicate.position, 1, 0);
            }
        }
        const leftFacts = this.conditions(a);
        for (let i: uint32 = 0; i < rowCount(leftFacts); i += 1) {
            const fact: Assumption = rowAt(leftFacts, i);
            const key = fact.predicate.position;
            if ((both || available.lookup(key, 1) !== null) && available.insert(key, 0, 0) === null) {
                appendRow(retained, fact);
            }
        }
        if (alternative === null && rowCount(retained) === 0) {
            return this.identify(base);
        }
        const scope = new Scope(rowAt(this.scopes, owner.position).owner, parent);
        const local = this.enter(scope);
        const subject = subjectOf(local, type);
        for (let i: uint32 = 0; i < rowCount(retained); i += 1) {
            this.assume(subject, rowAt(retained, i));
        }
        if (alternative !== null) {
            this.assume(subject, alternative);
            if (!subjectType(a).same(type)) {
                this.assume(subjectOf(local, subjectType(a)), alternative);
            }
            if (!subjectType(b).same(type)) {
                this.assume(subjectOf(local, subjectType(b)), alternative);
            }
        }
        this.seal(local);
        return this.identify(subject);
    }

    // The parent must already be sealed, including the global region at the root.
    // A child's inherited views can then be materialized once, on first extension.
    enter(this: mut<TypeBounds>, scope: Scope): ScopeId {
        if (this.sealed.lookup(region(scope.parent), 0) === null) {
            throw new Error("Unsealed parent type evidence");
        }
        const next = rowCount(this.scopes);
        appendRow(this.scopes, scope);
        return new Id<Scope>(next);
    }

    private includes(facts: List<Assumption>, fact: Assumption): boolean {
        for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
            if (rowAt(facts, i).predicate.same(fact.predicate)) {
                return true;
            }
        }
        return false;
    }

    publish(this: mut<TypeBounds>, formal: TypeId, facts: owned<List<Assumption>>): void {
        if (this.subjects.lookup(0, formal.position) !== null) {
            throw new Error("Already registered formal evidence");
        }
        let fresh = new Evidence(formal);
        for (let i: uint32 = 0; i < rowCount(facts); i += 1) {
            const fact: Assumption = rowAt(facts, i);
            if (!this.includes(fresh.facts, fact)) {
                appendRow(fresh.facts, fact);
            }
        }
        this.subjects.insert(0, formal.position, rowCount(this.entries));
        this.sealed.insert(0, formal.position + 1, 0);
        appendRow(this.entries, move(fresh));
    }

    assume(this: mut<TypeBounds>, subject: Subject, fact: Assumption): void {
        const scope = subjectScope(subject);
        if (
            this.sealed.lookup(region(scope), 0) !== null ||
            (scope === null && this.sealed.lookup(0, subjectType(subject).position + 1) !== null)
        ) {
            throw new Error("Sealed type evidence");
        }
        const index = this.identify(subject).position;
        const prior = this.conditions(subject);
        if (this.includes(prior, fact)) {
            return;
        }
        const count = rowCount(prior);
        // Copy the inherited view only when this scope adds its first distinct fact.
        if (count !== 0 && rowCount(rowAt(this.entries, index).facts) === 0) {
            let view = createList<Assumption>();
            for (let i: uint32 = 0; i < count; i += 1) {
                appendRow(view, rowAt(prior, i));
            }
            let entry = editRow(this.entries, index);
            entry.facts = move(view);
        }
        appendRow(editRow(this.entries, index).facts, fact);
    }

    seal(this: mut<TypeBounds>, scope: ScopeId | null): void {
        this.sealed.insert(region(scope), 0, 0);
    }

    conditions(subject: Subject): borrow<List<Assumption>, this> {
        if (!is<ScopedSubject>(subject)) {
            const global = this.subjects.lookup(0, subject.position);
            if (global === null) {
                return this.empty;
            }
            return rowAt(this.entries, global).facts;
        }
        let scope: ScopeId | null = subject.scope;
        while (scope !== null) {
            const index = this.subjects.lookup(region(scope), subject.type.position);
            if (index !== null && rowCount(rowAt(this.entries, index).facts) !== 0) {
                return rowAt(this.entries, index).facts;
            }
            scope = rowAt(this.scopes, scope.position).parent;
        }
        return this.conditions(subject.type);
    }

    declareDomain(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, domain: Domain): void {
        if (this.binders.insert(owner.position, position, rowCount(this.domains)) !== null) {
            throw new Error("Duplicate binder domain");
        }
        appendRow(this.domains, domain);
    }

    // Install the normalized result promise once the entire tuple has domains.
    declarePromise(this: mut<TypeBounds>, owner: DeclarationId, position: uint32, predicate: TypeId): void {
        const index = this.binders.lookup(owner.position, position);
        const input = this.domain(owner, position);
        if (
            index === null ||
            !is<ConstructorInput>(input) ||
            input.promise !== null ||
            is<ConditionInput>(input.result)
        ) {
            throw new Error("Invalid constructor result promise");
        }
        const completed = new ConstructorInput(input.entries, input.result, predicate);
        replaceRow<Domain>(this.domains, index, completed);
    }

    domain(owner: DeclarationId, position: uint32): Domain {
        const index = this.binders.lookup(owner.position, position);
        return index === null ? valueInput : rowAt(this.domains, index);
    }

    declarePlain(this: mut<TypeBounds>, owner: DeclarationId): void {
        this.plainClasses.insert(owner.position, 0, 0);
    }

    plainClass(owner: DeclarationId): boolean {
        return this.plainClasses.lookup(owner.position, 0) !== null;
    }

    declareTransfer(this: mut<TypeBounds>, owner: DeclarationId, capability: TransferCapability): void {
        if (this.nominalClasses.insert(owner.position, 0, rowCount(this.claims)) !== null) {
            throw new Error("Duplicate transfer claim");
        }
        appendRow(this.claims, capability);
    }

    declareStorage(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, storage: HiddenStorage): boolean {
        if (this.storageSlots.insert(owner.position, slot, rowCount(this.storageFacts)) !== null) {
            return false;
        }
        appendRow(this.storageFacts, storage);
        return true;
    }

    storage(owner: DeclarationId, slot: uint32): HiddenStorage | null {
        const index = this.storageSlots.lookup(owner.position, slot);
        return index === null ? null : rowAt(this.storageFacts, index);
    }

    sameStorage(left: DeclarationId, right: DeclarationId, slot: uint32): boolean {
        const a = this.storage(left, slot);
        const b = this.storage(right, slot);
        return a === null || b === null ? a === null && b === null : a.same(b);
    }

    // A default is written. Its type comes later, and never if it has a finding.
    expectDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32): void {
        this.defaulted.insert(owner.position, slot, 0);
    }
    hasDefault(owner: DeclarationId, slot: uint32): boolean {
        return this.defaulted.lookup(owner.position, slot) !== null;
    }

    declareDefault(this: mut<TypeBounds>, owner: DeclarationId, slot: uint32, type: TypeId): void {
        if (this.defaults.insert(owner.position, slot, type.position) !== null) {
            throw new Error("Duplicate default");
        }
    }

    defaultType(owner: DeclarationId, slot: uint32): TypeId | null {
        const index = this.defaults.lookup(owner.position, slot);
        return index === null ? null : new Id<TypeRow>(index);
    }

    excludeSuspension(this: mut<TypeBounds>, owner: DeclarationId): void {
        this.exclusions.insert(owner.position, 0, 0);
    }

    excludesSuspension(owner: DeclarationId): boolean {
        return this.exclusions.lookup(owner.position, 0) !== null;
    }

    confine(this: mut<TypeBounds>, owner: DeclarationId): void {
        this.confined.insert(owner.position, 0, 0);
    }

    threadBoundClass(owner: DeclarationId): boolean {
        return this.confined.lookup(owner.position, 0) !== null;
    }

    stateThread(this: mut<TypeBounds>, owner: DeclarationId, capability: ThreadCapability): void {
        this.stated.insert(owner.position, capability.send ? 1 : 0, 0);
    }

    statesThread(owner: DeclarationId, capability: ThreadCapability): boolean {
        const promise: borrow<ThreadPromise | null> = this.promise(owner, capability);
        if (promise !== null) {
            return promise.count() === 0;
        }
        return this.stated.lookup(owner.position, capability.send ? 1 : 0) !== null;
    }

    trust(
        this: mut<TypeBounds>,
        owner: DeclarationId,
        capability: ThreadCapability,
        conditions: owned<PairIndex>,
    ): void {
        if (this.trusted.insert(owner.position, capability.send ? 1 : 0, rowCount(this.promises)) !== null) {
            throw new Error("Duplicate thread promise");
        }
        appendRow(this.promises, new ThreadPromise(move(conditions)));
    }

    promise(owner: DeclarationId | null, capability: ThreadCapability): borrow<ThreadPromise | null, this> {
        if (owner === null) {
            return this.absent;
        }
        const index = this.trusted.lookup(owner.position, capability.send ? 1 : 0);
        if (index === null) {
            return this.absent;
        }
        return rowAt(this.promises, index);
    }

    nominal(owner: DeclarationId): TransferCapability | null {
        const claim = this.nominalClasses.lookup(owner.position, 0);
        return claim === null ? null : rowAt(this.claims, claim);
    }
}
