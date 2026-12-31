import { chargeSpecialization } from "../../diagnostics/dimensions.js";
import { Filled } from "../../signatures/contracts/applications.js";
import { accepts } from "../../types/relations/relations.js";
import type { Types } from "../../types/formation/formation.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Finding } from "../../diagnostics/finding.js";
import { issueBOUND01 } from "../../diagnostics/codes.js";
import { missingBound, uniformSupplier } from "../../signatures/relations/constructor-bounds.js";
import { Id } from "../../base/identity/id.js";
import { NumericOperation } from "../../types/domains/operators.js";
import { Proven, Question, supplier } from "../../signatures/relations/conditions.js";
import { IdList } from "../../base/identity/list.js";
import { type RequirementTarget, SlotTarget, type Call } from "../../core/operations/call.js";
import { type Projection, type ProjectedWitness, StringJoin } from "../../instances/witnesses.js";
import { InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type ImplicitlyCopyable, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { Application, Specialization } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import { kindInterface, kindString } from "../../types/domains/domains.js";
import type { ResultBindingId } from "../../types/rows/origins.js";
import {
    Claim,
    noArguments,
    ParameterList,
    readPassing,
    type TypeId,
    type TypeList,
    type TypeRange,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import type { Selected } from "../../typing/rows/targets.js";
import { slotOf } from "./deliveries.js";
import type { Quotes } from "../../types/rows/type-rows.js";
import { ClosedTypes, type Quotation } from "../../types/formation/quotations.js";

// A private calculation has no inputs. A structural copy reads a single value of the type it returns.
export function generatedHeader(headers: mut<Headers>, result: TypeId, copy: ResultBindingId | null): CallableHeader {
    let types = headers.editTypes();
    let inputs = new ParameterList();
    if (copy !== null) {
        inputs.append(types.representation(result), readPassing);
    }
    const binding = copy ?? types.ownedBinding();
    const signature = types.callable(inputs, result, binding);
    return new CallableHeader(signature, null, result, null, null);
}

// Static members have no applied owner. An open scalar requirement has
// a subject but no receiver. It never constructs its subject.
export function constructedType(target: Selected): TypeId | null {
    return target.bound === null && target.header.receiver === null ? target.owner : null;
}

// Interned quotation arguments are part of the application identity.
export function selectedKey(target: Selected, quotes: Quotes | null): InstanceKey {
    return new InstanceKey(target.declaration, target.owner, target.actuals, quotes);
}

// Rebind the already selected callable. The arguments here belong to the caller.
export function bind(
    headers: mut<Headers>,
    key: InstanceKey,
    site: Span,
    reports: mut<Reports>,
): Specialization | null {
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
        inputs.append(headers.types().argument(key.actuals, i));
    }
    return new Application(key.declaration(), key.owner).bind(headers, inputs, site, reports);
}

// An interface slot needs the substituted types to complete their layouts before it can finish the result.
export function appliedHeader(
    bindings: Bindings,
    headers: mut<Headers>,
    key: InstanceKey,
    site: Span,
    reports: mut<Reports>,
): CallableHeader | null {
    const header = headers.at(key.declaration());
    if (!is<CallableHeader>(header)) {
        throw new Error("Missing callable of a selected key");
    }
    if (key.actuals.count === 0 && (key.owner === null || headers.types().argumentCount(key.owner) === 0)) {
        return header;
    }
    const application = bind(headers, key, site, reports);
    return application === null ? null : application.signature(bindings, headers, header, site, reports);
}

export function signature(
    bindings: Bindings,
    headers: mut<Headers>,
    key: InstanceKey,
    site: Span,
    reports: mut<Reports>,
): CallableHeader | null {
    const selected = appliedHeader(bindings, headers, key, site, reports);
    if (selected === null) {
        return null;
    }
    return headers.resultContract(selected, selected.receiver === null ? key.owner : null, site, reports);
}

// The types in the arrows of a call, as they are in the instance. Null if the work is refused.
function closedTypes(
    headers: mut<Headers>,
    context: Specialization,
    quotes: Quotes,
    site: Span,
    reports: mut<Reports>,
): ClosedTypes | null {
    let types = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < quotes.count; i += 1) {
        const input = headers.types().quoted.at(quotes, i);
        if (is<Id<Quotation>>(input)) {
            headers.types().quoted.rows.collect(input, types);
        }
    }
    let map = new ClosedTypes();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        if (map.has(types.at(i))) {
            continue;
        }
        const type = context.project(headers, types.at(i), site, reports);
        if (type === null) {
            return null;
        }
        map.add(types.at(i), type);
    }
    return move(map);
}

export class CallProjection implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly changed: boolean;
    readonly widen: TypeId | null;
    constructor(key: InstanceKey, changed: boolean, widen: TypeId | null) {
        this.key = key;
        this.changed = changed;
        this.widen = widen;
    }
}

export class ObservedCall {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly rows: borrow<BodyRows, rows>;
    private readonly call: Call;
    private readonly node: NodeId;
    private readonly enclosing: Span;

    constructor(bindings: Bindings, rows: BodyRows, call: Call, node: NodeId, enclosing: Span) {
        this.bindings = bindings;
        this.rows = rows;
        this.call = call;
        this.node = node;
        this.enclosing = enclosing;
    }
    private members(headers: mut<Headers>, key: InstanceKey, reports: mut<Reports>): InstanceKey | null {
        const site = this.bindings.syntax().span(this.node);
        let actuals = new IdList<TypeRow>();
        let changed = false;
        const inputs = this.call.inputs;
        if (!reports.admitWork(chargeSpecialization, key.actuals.count, site)) {
            return null;
        }
        for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
            const full = headers.types().argument(key.actuals, i);
            let arms = new IdList<TypeRow>();
            if (!reports.admitWork(chargeSpecialization, inputs.count, site)) {
                return null;
            }
            for (let j: uint32 = 0; j < inputs.count; j += 1) {
                const input = this.rows.pool.at(inputs, j);
                const binder = this.rows.binder(input);
                if (binder !== null && binder === i) {
                    const current = this.rows.live(input);
                    if (current === null || current.same(full)) {
                        arms.clear();
                        break;
                    }
                    arms.append(current);
                }
            }
            const type =
                arms.count() === 0
                    ? full
                    : arms.count() === 1
                      ? arms.at(0)
                      : headers.editTypes().union(arms, reports, site);
            if (type === null) {
                return null;
            }
            if (!type.same(full)) {
                changed = true;
            }
            actuals.append(type);
        }
        if (!changed) {
            return key;
        }
        const result = new Application(key.declaration(), key.owner).bind(headers, actuals, site, reports);
        return result === null ? null : new InstanceKey(key.declaration(), key.owner, result.actuals(), key.quotes);
    }

    private fits(types: Types, old: CallableHeader, next: CallableHeader, reports: mut<Reports>): boolean {
        const site = this.bindings.syntax().span(this.node);
        const a = old.signature;
        const b = next.signature;
        const receiver = old.receiver;
        const current = next.receiver;
        if (receiver === null ? current !== null : current === null || !receiver.same(current)) {
            return false;
        }
        const offset: uint32 = receiver === null ? 0 : 1;
        const inputs = this.call.inputs;
        const count = types.parameterCount(a);
        if (count !== types.parameterCount(b) || count + offset !== inputs.count) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const supplied = types.input(a, i);
            const wanted = types.input(b, i);
            if (!supplied.access.same(wanted.access)) {
                return false;
            }
            if (supplied.type.same(wanted.type)) {
                continue;
            }
            const input = this.rows.pool.at(inputs, i + offset);
            const live = this.rows.live(input);
            if (live === null || wanted.access.mutable() || !accepts(types, wanted.type, live, reports, site)) {
                return false;
            }
        }
        return (
            types.resultBindingId(a).same(types.resultBindingId(b)) &&
            accepts(types, types.resultType(a), types.resultType(b), reports, site)
        );
    }

    private valid(headers: mut<Headers>, key: InstanceKey, reports: mut<Reports>): boolean {
        const site = this.bindings.syntax().span(this.node);
        const applied = bind(headers, key, site, reports);
        if (applied === null) {
            return false;
        }
        const scope = applied.callable;
        if (scope === null) {
            return true;
        }
        for (let i: uint32 = 0; i < scope.count; i += 1) {
            const filled = Filled.at(headers.types(), scope, applied.enclosing, i);
            if (missingBound(this.bindings, headers, filled, this.node, reports) !== null) {
                return false;
            }
        }
        return !reports.stopped();
    }
    project(headers: mut<Headers>, ordinary: InstanceKey, reports: mut<Reports>): CallProjection | null {
        const before = reports.findingCount();
        if (this.valid(headers, ordinary, reports)) {
            return new CallProjection(ordinary, false, null);
        }
        if (reports.stopped() || reports.findingCount() !== before) {
            return null;
        }
        const key = this.members(headers, ordinary, reports);
        if (key === null) {
            return null;
        }
        const site = this.bindings.syntax().span(this.node);
        const same = key.actuals.start === ordinary.actuals.start && key.actuals.domain === ordinary.actuals.domain;
        if (same || !this.valid(headers, key, reports)) {
            if (!reports.stopped() && reports.findingCount() === before) {
                reports.report(Finding.plain(issueBOUND01, site, this.enclosing));
            }
            return null;
        }
        const old = signature(this.bindings, headers, ordinary, site, reports);
        const next = signature(this.bindings, headers, key, site, reports);
        if (old === null || next === null) {
            return null;
        }
        if (!this.fits(headers.types(), old, next, reports)) {
            if (!reports.stopped()) {
                reports.report(Finding.plain(issueBOUND01, site, this.enclosing));
            }
            return null;
        }
        const result = headers.types().resultType(next.signature);
        const widen = result.same(headers.types().resultType(old.signature)) ? null : result;
        return new CallProjection(key, true, widen);
    }
}

export class NestedCalls {
    private readonly context: Specialization;
    private readonly enclosing: Quotes | null;
    private readonly site: Span;

    constructor(context: Specialization, enclosing: Quotes | null, site: Span) {
        this.context = context;
        this.enclosing = enclosing;
        this.site = site;
    }

    project(headers: mut<Headers>, key: InstanceKey, reports: mut<Reports>): InstanceKey | null {
        const context = this.context;
        const site = this.site;
        const receiver = key.owner;
        const owner = receiver === null ? null : context.project(headers, receiver, site, reports);
        if (receiver !== null && owner === null) {
            return null;
        }
        let inputs = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
            const template = headers.types().argument(key.actuals, i);
            const type = context.project(headers, template, site, reports);
            if (type === null) {
                return null;
            }
            inputs.append(type);
        }
        const application = new Application(key.declaration(), owner).bind(headers, inputs, site, reports);
        if (application === null) {
            return null;
        }
        const quotes = key.quotes;
        const actuals = application.actuals();
        if (quotes === null) {
            return new InstanceKey(key.declaration(), owner, actuals, null);
        }
        const map = closedTypes(headers, context, quotes, site, reports);
        if (map === null) {
            return null;
        }
        let types = headers.editTypes();
        const closed = types.quoted.close(this.enclosing, quotes, map);
        return new InstanceKey(key.declaration(), owner, actuals, closed);
    }
}

export class Methods implements Projection {
    private readonly bindings: borrow<Bindings, bindings>;
    private headers: mut<Headers, headers>;
    private readonly context: Specialization;
    private readonly site: Span;

    constructor(bindings: Bindings, headers: mut<Headers>, context: Specialization, site: Span) {
        this.bindings = bindings;
        this.headers = headers;
        this.context = context;
        this.site = site;
    }

    bound(target: RequirementTarget): TypeRange {
        const head = target.head;
        if (is<Id<TypeRow>>(head)) {
            return this.headers.types().actuals(head);
        }
        const parameters = this.headers.scalarCalls().parameters(head, target.signature);
        if (parameters === null) {
            throw new Error("Missing selected scalar call");
        }
        return parameters;
    }
    term(range: TypeRange, index: uint32): TypeId {
        return this.headers.types().argument(range, index);
    }

    apply(this: mut<Methods>, term: TypeId, reports: mut<Reports>): TypeId | null {
        return this.context.project(this.headers, term, this.site, reports);
    }

    // The ordinary witness walk has already projected the parameters in
    // declaration order. Never look up a name or rank another candidate.
    private scalar(
        this: mut<Methods>,
        target: RequirementTarget,
        wanted: TypeList,
        reports: mut<Reports>,
    ): InstanceKey | null {
        const domain = this.headers.editTypes().internSequence(wanted);
        const head = target.head;
        if (is<Id<TypeRow>>(head)) {
            throw new Error("Expected a scalar family");
        }
        const chosen = this.headers.scalarCalls().selected(head, target.signature, domain);
        const application = new InstanceKey(chosen.declaration, chosen.owner, chosen.actuals, null);
        const key = new NestedCalls(this.context, null, this.site).project(this.headers, application, reports);
        if (key === null) {
            return null;
        }
        const actual = appliedHeader(this.bindings, this.headers, key, this.site, reports);
        if (actual === null) {
            return null;
        }
        const expected = this.apply(target.signature, reports);
        if (expected === null) {
            return null;
        }
        if (!actual.signature.same(expected)) {
            throw new Error("Closed scalar signature differs from its proof");
        }
        return key;
    }

    method(
        this: mut<Methods>,
        target: RequirementTarget,
        receiver: TypeId,
        wanted: TypeList,
        actuals: TypeList,
        reports: mut<Reports>,
    ): ProjectedWitness | null {
        const head = target.head;
        if (!is<Id<TypeRow>>(head)) {
            return this.scalar(target, wanted, reports);
        }
        if (this.headers.types().kind(receiver).same(kindInterface)) {
            return new SlotTarget(slotOf(this.bindings, target.requirement));
        }
        const owner = this.headers.types().nominalOwner(head);
        const contract = this.headers.editTypes().nominal(owner, wanted, kindInterface);
        const predicate = this.headers.editTypes().predicate(new Claim(contract));
        const member = this.bindings.definition(target.requirement);
        const question = new Question(receiver, predicate, noArguments, member);
        let chosen = member;
        let specialization = noArguments;
        if (this.headers.types().constructorArity(receiver) !== 0) {
            const parameter = this.headers.types().variable(target.owner);
            const source = uniformSupplier(this.bindings, this.headers, parameter, question, reports);
            if (source === null) {
                if (!reports.stopped()) {
                    reports.report(Finding.plain(issueBOUND01, this.site, null));
                }
                return null;
            }
            chosen = source;
        } else {
            const proof = supplier(this.bindings, this.headers, question, member, reports);
            if (!is<Proven>(proof) || proof.supplier === null) {
                if (reports.stopped()) {
                    return null;
                }
                throw new Error("Missing supplier for a proven requirement");
            }
            chosen = proof.supplier;
            specialization = proof.specialization;
        }
        const method = this.bindings.ownerOf(chosen);
        if (method === null) {
            throw new Error("Missing supplier declaration");
        }
        const group = this.bindings.operatorMethod(target.requirement);
        if (group !== null && group.slot.operation !== null) {
            if (!method.same(target.requirement)) {
                return new InstanceKey(method, null, specialization, null);
            }
            const signature = this.apply(target.signature, reports);
            if (signature === null) {
                return null;
            }
            const left = this.headers.types().parameterType(signature, 0);
            if (this.headers.types().kind(left).same(kindString)) {
                return new StringJoin();
            }
            return NumericOperation.select(group.slot.operation, this.headers.types().numericDomain(left));
        }
        const header = this.headers.at(method);
        if (!is<CallableHeader>(header)) {
            throw new Error("Missing supplier header");
        }
        const supplierOwner = header.receiver === null ? null : receiver;
        const applied = new Application(method, supplierOwner).bind(this.headers, actuals, this.site, reports);
        return applied === null ? null : new InstanceKey(method, supplierOwner, applied.actuals(), null);
    }
}
