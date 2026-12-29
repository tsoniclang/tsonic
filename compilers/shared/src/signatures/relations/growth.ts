// Classes and interfaces that need themselves with a larger type argument each time. No closed type of them has an end, so such
// a declaration is refused before a type is closed.
import { Circles } from "../../base/order/circles.js";
import { Graph } from "../../base/order/graph.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueSIG12 } from "../../diagnostics/codes.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { Field } from "../../syntax/nodes/declaration.js";
import {
    kindCallable,
    kindInterface,
    kindNominal,
    kindSelf,
    kindStaticValue,
    kindUnion,
    kindVariable,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { CallableHeader, FieldHeader, InterfaceHeader } from "../types/publication.js";

// Why a type is needed: a member of this class or interface, written here.
class Reason implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly site: Span;

    constructor(owner: DeclarationId, site: Span) {
        this.owner = owner;
        this.site = site;
    }
}

// A type parameter stands in the type argument for another type parameter.
class Edge implements ImplicitlyCopyable {
    readonly from: uint32;
    readonly to: uint32;
    // The argument is larger than the parameter.
    readonly grows: boolean;
    readonly reason: Reason;

    constructor(from: uint32, to: uint32, grows: boolean, reason: Reason) {
        this.from = from;
        this.to = to;
        this.grows = grows;
        this.reason = reason;
    }
}

// One way through an argument: to which parameter it leads, and whether everything on it is below something that is no union.
class Step implements ImplicitlyCopyable {
    readonly to: uint32;
    readonly grows: boolean;
    readonly reason: Reason;

    constructor(to: uint32, grows: boolean, reason: Reason) {
        this.to = to;
        this.grows = grows;
        this.reason = reason;
    }
}

function partCount(types: Types, type: TypeId): uint32 {
    const kind = types.kind(type);
    if (kind.same(kindCallable)) {
        return types.parameterCount(type) + 1;
    }
    // The type of the class that implements the interface. It has the same arguments each time.
    if (kind.same(kindSelf) || kind.same(kindStaticValue)) {
        return 0;
    }
    return kind.same(kindUnion) ? types.alternativeCount(type) : types.argumentCount(type);
}

function partAt(types: Types, type: TypeId, position: uint32): TypeId {
    const kind = types.kind(type);
    if (kind.same(kindCallable)) {
        return position === types.parameterCount(type) ? types.resultType(type) : types.parameterType(type, position);
    }
    return kind.same(kindUnion) ? types.alternative(type, position) : types.argument(type, position);
}

class Growth {
    // The number of each type parameter, by its declaration and position.
    private numbers: PairIndex;
    edges: List<Edge>;

    constructor() {
        this.numbers = new PairIndex();
        this.edges = createList<Edge>();
    }

    count(): uint32 {
        return this.numbers.count();
    }

    private number(this: mut<Growth>, declaration: DeclarationId, position: uint32): uint32 {
        const next = this.numbers.count();
        return this.numbers.insert(declaration.position, position, next) ?? next;
    }

    // All type parameters in the argument lead to the parameter that it stands for. A union does not make it larger: it has each
    // member once, so `T | null` in the place of `T` gives `T | null` again.
    private argument(
        this: mut<Growth>,
        types: Types,
        argument: TypeId,
        to: uint32,
        reason: Reason,
        reports: mut<Reports>,
    ): boolean {
        let inside = new IdList<TypeRow>();
        let plain = new IdList<TypeRow>();
        plain.append(argument);
        return (
            this.follow(types, new Step(to, false, reason), plain, inside, reports) &&
            this.follow(types, new Step(to, true, reason), inside, plain, reports)
        );
    }

    // A type is looked at once as a member of the argument, and once below something else. While the first is done, what stands
    // below something else is left for later.
    private follow(
        this: mut<Growth>,
        types: Types,
        step: Step,
        pending: mut<IdList<TypeRow>>,
        later: mut<IdList<TypeRow>>,
        reports: mut<Reports>,
    ): boolean {
        let seen = new PairIndex();
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (!types.open(type) || seen.insert(type.position, 0, 0) !== null) {
                continue;
            }
            const kind = types.kind(type);
            if (kind.same(kindVariable)) {
                const variable = types.variable(type);
                const from = this.number(variable.declaration, variable.position);
                appendRow(this.edges, new Edge(from, step.to, step.grows, step.reason));
                continue;
            }
            const count = partCount(types, type);
            if (!reports.admitWork(chargeHeaders, count, step.reason.site)) {
                return false;
            }
            for (let position: uint32 = 0; position < count; position += 1) {
                const part = partAt(types, type, position);
                if (step.grows || kind.same(kindUnion)) {
                    pending.append(part);
                } else {
                    later.append(part);
                }
            }
        }
        return true;
    }

    // A type that each closed type of the owner needs. False if the work is refused.
    need(this: mut<Growth>, types: Types, root: TypeId, reason: Reason, reports: mut<Reports>): boolean {
        let seen = new PairIndex();
        let pending = new IdList<TypeRow>();
        pending.append(root);
        while (pending.count() !== 0) {
            const type = pending.pop();
            if (!types.open(type) || types.kind(type).same(kindVariable) || seen.insert(type.position, 0, 0) !== null) {
                continue;
            }
            const count = partCount(types, type);
            if (!reports.admitWork(chargeHeaders, count, reason.site)) {
                return false;
            }
            const kind = types.kind(type);
            const declared = kind.same(kindNominal) || kind.same(kindInterface);
            for (let position: uint32 = 0; position < count; position += 1) {
                const part = partAt(types, type, position);
                pending.append(part);
                if (!declared) {
                    continue;
                }
                const to = this.number(types.nominalOwner(type), position);
                if (!this.argument(types, part, to, reason, reports)) {
                    return false;
                }
            }
        }
        return true;
    }
}

// What a closed type of a class or an interface needs: the types of the fields, or those of the methods. The methods of a class
// are needed only where they are called.
function collect(bindings: Bindings, headers: Headers, growth: mut<Growth>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const types: borrow<Types> = headers.types();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const parent = bindings.parent(id);
        if (parent === null) {
            continue;
        }
        const header = headers.at(id);
        const node = bindings.definition(id);
        if (is<FieldHeader>(header)) {
            const form = syntax.production(node);
            const site = is<Field>(form) ? form.annotation.of(node) : node;
            if (!growth.need(types, header.type, new Reason(parent, syntax.span(site)), reports)) {
                return false;
            }
        } else if (is<CallableHeader>(header) && is<InterfaceHeader>(headers.at(parent))) {
            if (!growth.need(types, header.signature, new Reason(parent, syntax.span(node)), reports)) {
                return false;
            }
        }
    }
    return true;
}

// The place has a finding already, for example because the storage of the class has no end either.
function reported(reports: Reports, site: Span): boolean {
    for (let position: uint32 = 0; position < reports.findingCount(); position += 1) {
        const span = reports.spanAt(position);
        if (span.start() === site.start() && span.end() === site.end() && span.key().compare(site.key()) === 0) {
            return true;
        }
    }
    return false;
}

// Whether every closed type has an end. Null if the work is refused or no finding is taken any more.
export function endingTypes(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean | null {
    let growth = new Growth();
    if (!collect(bindings, headers, growth, reports)) {
        return null;
    }
    let graph = new Graph(growth.count());
    for (let position: uint32 = 0; position < rowCount(growth.edges); position += 1) {
        const edge: Edge = rowAt(growth.edges, position);
        graph.connect(edge.from, edge.to);
    }
    const circles = new Circles(graph);
    let ends = true;
    for (let position: uint32 = 0; position < rowCount(growth.edges); position += 1) {
        const edge: Edge = rowAt(growth.edges, position);
        const circle = circles.of(edge.from);
        const other = circles.of(edge.to);
        if (!edge.grows || circle === null || other === null || circle !== other) {
            continue;
        }
        ends = false;
        if (reported(reports, edge.reason.site)) {
            continue;
        }
        const name = bindings.syntax().span(bindings.nameNode(edge.reason.owner));
        if (!reports.report(Finding.plain(issueSIG12, edge.reason.site, name))) {
            return null;
        }
    }
    return ends;
}
