import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Table } from "../base/table.js";
import { type EvaluationTarget, type RequirementTarget, SlotTarget } from "../core/call.js";
import { DeliveryKey, type InstanceKey } from "../core/key.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Keys } from "../instances/keys.js";
import type { References } from "../instances/part.js";
import type { Template } from "../instances/template.js";
import { witness } from "../instances/witnesses.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, type mut, type uint32 } from "../platform/core.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Specialization } from "../signatures/specialize.js";
import type { Span } from "../source/span.js";
import type { Node, NodeId } from "../syntax/node.js";
import { kindInterface } from "../types/domains.js";
import type { TypedRows } from "../typing/body.js";
import { DirectCall, FunctionReference, Required, Shown } from "../typing/expressions.js";
import type { Selected } from "../typing/targets.js";
import { bind, Methods, project, selectedKey } from "./applications.js";
import { implementations } from "./deliveries.js";
import { Decisions } from "./decisions.js";
import type { Demand } from "./demand.js";
import type { Shared } from "./instantiate.js";
import { Applied, type Requests } from "./requests.js";
import type { Proof, Templates } from "./templates.js";
import { generic, written } from "./translation.js";

// One application of a generic function, as its bodies see it.
class Applying {
    readonly application: Applied;
    readonly context: Specialization;
    readonly proof: borrow<Proof, proof>;
    // The requests that this application contains.
    private sites: PairIndex;
    private pending: IdList<Node>;

    constructor(application: Applied, context: Specialization, proof: Proof) {
        this.application = application;
        this.context = context;
        this.proof = proof;
        this.sites = new PairIndex();
        this.pending = new IdList<Node>();
    }

    ask(this: mut<Applying>, targets: List<EvaluationTarget>): void {
        for (let i: uint32 = 0; i < rowCount(targets); i += 1) {
            const site = rowAt(targets, i).fragment;
            if (this.sites.insert(site.position, 0, 0) === null) this.pending.append(site);
        }
    }

    // A required value has a body of its own, which can ask for others.
    next(this: mut<Applying>): NodeId | null { return this.pending.count() === 0 ? null : this.pending.pop(); }

    // The class and the interface as this application sees them.
    pair(headers: mut<Headers>, shown: DeliveryKey, reports: mut<Reports>): DeliveryKey | null {
        const site = this.application.site;
        const concrete = this.context.project(headers, shown.concrete, site, reports);
        const seen = this.context.project(headers, shown.seen, site, reports);
        return concrete === null || seen === null ? null : new DeliveryKey(concrete, seen);
    }

    // In the order of the source, so that an inner request comes before the one around it.
    reserve(headers: mut<Headers>, group: mut<Demand>, inputs: mut<Requests>, rows: TypedRows, reports: mut<Reports>): boolean {
        const application = this.application;
        for (let i: uint32 = 0; rows.hasRequests && i < rows.expressions.count(); i += 1) {
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            if (!is<Required>(row.meaning) || this.sites.lookup(row.node.position, 0) === null) continue;
            const type = this.context.project(headers, row.type, application.site, reports);
            if (type === null) return false;
            inputs.applied(group, application, row.node, id, type);
        }
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
            if (!this.reserve(headers, group, inputs, rowAt(rows.arrows, i).rows, reports)) return false;
        }
        return true;
    }
}

// Only applications reached from a closed selection can require a concrete answer.
export class Activations {
    private keys: Keys;
    private sites: Table<InstanceKey, Span>;

    constructor() {
        this.keys = new Keys();
        this.sites = new Table<InstanceKey, Span>();
    }

    private note(this: mut<Activations>, headers: Headers, bindings: Bindings, key: InstanceKey, site: Span): void {
        if (!generic(bindings, headers, key.declaration) || !written(bindings, headers, key.declaration)) return;
        const id = this.keys.intern(key);
        if (id.position === this.sites.count()) this.sites.append(site);
    }

    // Only a class that is seen through an interface in this application has functions that can be called there.
    private delivered(this: mut<Activations>, headers: mut<Headers>, bindings: Bindings, pair: DeliveryKey, claim: NodeId,
        site: Span): void {
        const methods = implementations(bindings, headers, pair, claim);
        for (let i: uint32 = 0; i < rowCount(methods); i += 1) this.note(headers, bindings, rowAt(methods, i), site);
    }

    private required(this: mut<Activations>, headers: mut<Headers>, bindings: Bindings, target: RequirementTarget, applying: Applying,
        reports: mut<Reports>): boolean {
        const site = applying.application.site;
        let methods = new Methods(bindings, headers, applying.context, site);
        const key = witness(methods, target, reports);
        if (key === null) return false;
        if (!is<SlotTarget>(key)) this.note(headers, bindings, key, site);
        return true;
    }

    private shown(this: mut<Activations>, headers: mut<Headers>, bindings: Bindings, open: DeliveryKey, applying: Applying,
        reports: mut<Reports>): boolean {
        const site = applying.application.site;
        const pair = applying.pair(headers, open, reports);
        if (pair === null) return false;
        const types = headers.types();
        if (types.kind(pair.concrete).same(kindInterface) || types.open(pair.concrete)) return true;
        const claim = headers.shows(pair.concrete, pair.seen, site, reports);
        if (claim === null) {
            if (reports.stopped()) return false;
            throw new Error("Missing claim for an applied interface");
        }
        this.delivered(headers, bindings, pair, claim, site);
        return true;
    }

    // What an ordinary body selects. It has no requirement.
    read(this: mut<Activations>, headers: mut<Headers>, rows: TypedRows, bindings: Bindings, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(rows.expressionAt(i));
            const form = row.meaning;
            if (!is<DirectCall | FunctionReference | Shown>(form)) continue;
            const site = bindings.syntax().span(row.node);
            if (!reports.admitWork(chargeSpecialization, 1, site)) return false;
            if (is<Shown>(form)) {
                const pair = new DeliveryKey(rows.expressions.at(form.source).type, row.type);
                const known = headers.types().kind(pair.concrete).same(kindInterface) || headers.types().open(pair.concrete);
                if (known) continue;
                this.delivered(headers, bindings, pair, form.head, site);
                continue;
            }
            const target: borrow<Selected> = is<DirectCall>(form) ? form.target : form.target;
            if (target.bound === null) this.note(headers, bindings, selectedKey(target), site);
        }
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
            if (!this.read(headers, rowAt(rows.arrows, i).rows, bindings, reports)) return false;
        }
        return true;
    }

    // What the application contains of one template selects.
    private follow(this: mut<Activations>, headers: mut<Headers>, bindings: Bindings, template: Template, applying: mut<Applying>,
        reports: mut<Reports>): boolean {
        const site = applying.application.site;
        const shared: borrow<Shared> = applying.proof.shared;
        const before = reports.findingCount();
        let decisions = new Decisions(bindings, headers, applying.context, site);
        const own = template.part(decisions, shared.constants, reports);
        if (reports.stopped() || reports.findingCount() !== before) return false;
        const references: borrow<References> = own === null ? template.whole.references : own.references;
        const calls: borrow<IdList<InstanceKey>> = references.calls;
        if (!reports.admitWork(chargeSpecialization, calls.count(), site)) return false;
        for (let i: uint32 = 0; i < calls.count(); i += 1) {
            const key = shared.applications.at(calls.at(i));
            if (!generic(bindings, headers, key.declaration) || !written(bindings, headers, key.declaration)) continue;
            const closed = project(headers, applying.context, key, site, reports);
            if (closed === null) return false;
            this.note(headers, bindings, closed, site);
        }
        for (let i: uint32 = 0; i < rowCount(references.requirements); i += 1) {
            if (!this.required(headers, bindings, rowAt(references.requirements, i), applying, reports)) return false;
        }
        for (let i: uint32 = 0; i < references.deliveries.count(); i += 1) {
            const open = shared.deliveries.at(references.deliveries.at(i));
            if (!this.shown(headers, bindings, open, applying, reports)) return false;
        }
        applying.ask(references.evaluations);
        return true;
    }

    expand(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, inputs: mut<Requests>,
        templates: mut<Templates>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.keys.count(); i += 1) {
            const key = this.keys.at(i);
            const site: Span = this.sites.at(new Id<InstanceKey>(i));
            if (!templates.require(group.bindings, headers, key.declaration, reports)) return false;
            const context = bind(headers, key, site, reports);
            if (context === null) return false;
            const proof = templates.at(key.declaration);
            let applying = new Applying(new Applied(key, site, inputs.end()), context, proof);
            if (!this.follow(headers, group.bindings, proof.template(key.declaration), applying, reports)) return false;
            while (true) {
                const operand = applying.next();
                if (operand === null) break;
                if (!this.follow(headers, group.bindings, proof.operand(operand), applying, reports)) return false;
            }
            const rows: borrow<TypedRows> = templates.sources.at(key.declaration).rows();
            if (!applying.reserve(headers, group, inputs, rows, reports)) return false;
        }
        return true;
    }
}
