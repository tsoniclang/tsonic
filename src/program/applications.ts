import { IdList } from "../base/id-list.js";
import { type RequirementTarget, SlotTarget } from "../core/call.js";
import type { Projection } from "../instances/witnesses.js";
import { InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import { CallableHeader } from "../signatures/publication.js";
import { Application, type Specialization } from "../signatures/specialize.js";
import type { Span } from "../source/span.js";
import { kindInterface } from "../types/domains.js";
import { projectedBinding, ResultProjection } from "../types/origin-projection.js";
import { noArguments, ParameterList, type TypeId, type TypeList, type TypeRange, type TypeRow } from "../types/type-rows.js";
import type { Selected } from "../typing/targets.js";
import { slotOf, supplier } from "./deliveries.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { type Quotation, Quotations, Quotes, type TypeMap } from "../types/quotations.js";
import type { NodeId } from "../syntax/node.js";

// `quotes` is the first arrow that the call gives to an `ast` parameter.
export function selectedKey(target: Selected, quotes: NodeId | null): InstanceKey {
    return new InstanceKey(target.declaration, target.owner, target.actuals, quotes);
}

// Rebind the already selected callable. The arguments here belong to the caller.
export function bind(headers: mut<Headers>, key: InstanceKey, site: Span, reports: mut<Reports>): Specialization | null {
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < key.actuals.count; i += 1) inputs.append(headers.types().argument(key.actuals, i));
    return new Application(key.declaration, key.owner).bind(headers, inputs, site, reports);
}

// A constructor returns its owner. An ordinary result may also name a field that has just become concrete.
function resultContract(headers: mut<Headers>, header: CallableHeader, constructed: TypeId | null, site: Span,
    reports: mut<Reports>): CallableHeader | null {
    const type = header.signature;
    if (constructed === null && !headers.types().resultBinding(type).needsProjection()) return header;
    const result = constructed ?? headers.types().resultType(type);
    let inputs = new ParameterList();
    for (let i: uint32 = 0; i < headers.types().parameterCount(type); i += 1) {
        const input = headers.types().input(type, i);
        inputs.append(input.type, input.access);
    }
    const output = new ResultProjection(type, result);
    const binding = projectedBinding(headers.editTypes(), output, inputs, reports, site);
    if (binding === null) return null;
    const signature = headers.editTypes().callable(inputs, result, binding);
    return new CallableHeader(signature, header.receiver, header.bodyResult, header.external);
}

export function signature(bindings: Bindings, headers: mut<Headers>, key: InstanceKey, site: Span, reports: mut<Reports>): CallableHeader | null {
    const header = headers.at(key.declaration);
    if (!is<CallableHeader>(header)) throw new Error("Missing callable of a selected key");
    if (key.actuals.count === 0 && (key.owner === null || headers.types().argumentCount(key.owner) === 0)) {
        return resultContract(headers, header, header.receiver === null ? key.owner : null, site, reports);
    }
    const application = bind(headers, key, site, reports);
    if (application === null) return null;
    const selected = application.signature(bindings, headers, header, site, reports);
    if (selected === null) return null;
    return resultContract(headers, selected, selected.receiver === null ? key.owner : null, site, reports);
}

class ClosedTypes implements TypeMap {
    private rows: PairIndex;

    constructor() { this.rows = new PairIndex(); }

    has(id: TypeId): boolean { return this.rows.lookup(id.position, 0) !== null; }
    add(this: mut<ClosedTypes>, id: TypeId, type: TypeId): void { this.rows.insert(id.position, 0, type.position); }

    type(id: TypeId): TypeId {
        const type = this.rows.lookup(id.position, 0);
        if (type === null) throw new Error("Missing type of an arrow");
        return new Id<TypeRow>(type);
    }
}

// The arrows of a call with the types of the instance. Null if the work is refused.
function closedArrows(headers: mut<Headers>, context: Specialization, quotes: Quotes, site: Span, reports: mut<Reports>): Quotations | null {
    let types = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < quotes.count; i += 1) {
        headers.types().quoted.rows.collect(new Id<Quotation>(quotes.first.position + i), types);
    }
    let map = new ClosedTypes();
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        if (map.has(types.at(i))) continue;
        const type = context.project(headers, types.at(i), site, reports);
        if (type === null) return null;
        map.add(types.at(i), type);
    }
    let rows = new Quotations();
    for (let i: uint32 = 0; i < quotes.count; i += 1) {
        rows.close(headers.types().quoted.rows, new Id<Quotation>(quotes.first.position + i), map);
    }
    return move(rows);
}

// The same call in an instance of the function around it.
export function project(headers: mut<Headers>, context: Specialization, key: InstanceKey, site: Span,
    reports: mut<Reports>): InstanceKey | null {
    const receiver = key.owner;
    const owner = receiver === null ? null : context.project(headers, receiver, site, reports);
    if (receiver !== null && owner === null) return null;
    let inputs = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
        const template = headers.types().argument(key.actuals, i);
        const type = context.project(headers, template, site, reports);
        if (type === null) return null;
        inputs.append(type);
    }
    const application = new Application(key.declaration, owner).bind(headers, inputs, site, reports);
    if (application === null) return null;
    const place = key.quotes;
    const actuals = application.actuals();
    if (place !== null && headers.types().quoted.find(place, owner, actuals) === null) {
        const quotes = headers.types().quoted.at(place, receiver, key.actuals);
        const rows = closedArrows(headers, context, quotes, site, reports);
        if (rows === null) return null;
        let types = headers.editTypes();
        types.quoted.keep(owner, actuals, rows, new Quotes(place, new Id<Quotation>(0), quotes.count));
    }
    return new InstanceKey(key.declaration, owner, actuals, place);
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

    bound(target: RequirementTarget): TypeRange { return this.headers.bound(target.head).environment.actuals; }
    term(range: TypeRange, index: uint32): TypeId { return this.headers.types().argument(range, index); }

    apply(this: mut<Methods>, term: TypeId, reports: mut<Reports>): TypeId | null {
        return this.context.project(this.headers, term, this.site, reports);
    }

    method(this: mut<Methods>, target: RequirementTarget, receiver: TypeId, wanted: TypeList,
        actuals: TypeList, reports: mut<Reports>): InstanceKey | SlotTarget | null {
        if (this.headers.types().kind(receiver).same(kindInterface)) return new SlotTarget(slotOf(this.bindings, target.requirement));
        const bound = this.headers.bound(target.head);
        const claim = this.headers.witness(receiver, bound.environment.owner, wanted, this.site, reports);
        if (claim === null) {
            if (reports.stopped()) return null;
            throw new Error("Missing implementation claim for an applied requirement");
        }
        const method = this.headers.implementation(claim, target.requirement);
        if (method === null) throw new Error("Unproved interface member");
        if (this.bindings.parent(method) === null) return supplier(this.bindings, this.headers, method, receiver, noArguments);
        const applied = new Application(method, receiver).bind(this.headers, actuals, this.site, reports);
        return applied === null ? null : new InstanceKey(method, receiver, applied.actuals(), null);
    }
}
