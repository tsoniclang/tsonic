import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import { RequirementTarget, SlotTarget } from "../core/call.js";
import { DeliveryKey, type InstanceKey } from "../core/key.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Keys } from "../instances/keys.js";
import { witness } from "../instances/witnesses.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, is, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Specialization } from "../signatures/specialize.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import { kindInterface } from "../types/domains.js";
import type { TypedRows } from "../typing/body.js";
import { DirectCall, FunctionReference, Required, Shown } from "../typing/expressions.js";
import type { Selected } from "../typing/targets.js";
import { bind, Methods, project, selectedKey } from "./applications.js";
import { implementations } from "./deliveries.js";
import type { Demand } from "./demand.js";
import { Applied, type Requests } from "./requests.js";
import type { Templates } from "./templates.js";
import { generic, written } from "./translation.js";

class Projection {
    readonly application: Applied;
    readonly context: Specialization;

    constructor(application: Applied, context: Specialization) {
        this.application = application;
        this.context = context;
    }

    // The class and the interface as this application sees them.
    pair(headers: mut<Headers>, shown: DeliveryKey, reports: mut<Reports>): DeliveryKey | null {
        const site = this.application.site;
        const concrete = this.context.project(headers, shown.concrete, site, reports);
        const seen = this.context.project(headers, shown.seen, site, reports);
        return concrete === null || seen === null ? null : new DeliveryKey(concrete, seen);
    }

    claim(headers: mut<Headers>, pair: DeliveryKey, reports: mut<Reports>): NodeId | null {
        const claim = headers.shows(pair.concrete, pair.seen, this.application.site, reports);
        if (claim === null && !reports.stopped()) throw new Error("Missing claim for an applied interface");
        return claim;
    }

    reserve(headers: mut<Headers>, group: mut<Demand>, inputs: mut<Requests>, rows: TypedRows,
        reports: mut<Reports>): boolean {
        const application = this.application;
        for (let i: uint32 = 0; rows.hasRequests && i < rows.expressions.count(); i += 1) {
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            if (!is<Required>(row.meaning) || headers.learned(row.node) !== null) continue;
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

    private required(this: mut<Activations>, headers: mut<Headers>, bindings: Bindings, target: Selected, projection: Projection,
        reports: mut<Reports>): boolean {
        const head = target.bound;
        const owner = target.owner;
        if (head === null || owner === null) return true;
        const site = projection.application.site;
        const wanted = new RequirementTarget(owner, target.declaration, target.actuals, head, target.header.signature);
        let methods = new Methods(bindings, headers, projection.context, site);
        const key = witness(methods, wanted, reports);
        if (key === null) return false;
        if (!is<SlotTarget>(key)) this.note(headers, bindings, key, site);
        return true;
    }

    read(this: mut<Activations>, headers: mut<Headers>, rows: TypedRows, projection: Projection | null,
        bindings: Bindings, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(rows.expressionAt(i));
            const form = row.meaning;
            if (!is<DirectCall | FunctionReference | Shown>(form)) continue;
            const site = projection === null ? bindings.syntax().span(row.node) : projection.application.site;
            if (is<Shown>(form)) {
                if (!reports.admitWork(chargeSpecialization, 1, site)) return false;
                const shown = new DeliveryKey(rows.expressions.at(form.source).type, row.type);
                const pair = projection === null ? shown : projection.pair(headers, shown, reports);
                if (pair === null) return false;
                const types = headers.types();
                if (types.kind(pair.concrete).same(kindInterface) || types.open(pair.concrete)) continue;
                const claim = projection === null ? form.head : projection.claim(headers, pair, reports);
                if (claim === null) return false;
                this.delivered(headers, bindings, pair, claim, site);
                continue;
            }
            const target: borrow<Selected> = is<DirectCall>(form) ? form.target : form.target;
            if (target.bound !== null) {
                // An ordinary body has no requirement.
                if (!reports.admitWork(chargeSpecialization, 1, site)
                    || (projection !== null && !this.required(headers, bindings, target, projection, reports))) return false;
                continue;
            }
            const key = selectedKey(target);
            if (!generic(bindings, headers, key.declaration) || !written(bindings, headers, key.declaration)) continue;
            if (!reports.admitWork(chargeSpecialization, 1, site)) return false;
            const closed = projection === null ? key : project(headers, projection.context, key, site, reports);
            if (closed === null) return false;
            this.note(headers, bindings, closed, site);
        }
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
            if (!this.read(headers, rowAt(rows.arrows, i).rows, projection, bindings, reports)) return false;
        }
        return true;
    }

    expand(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, inputs: mut<Requests>,
        templates: mut<Templates>, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.keys.count(); i += 1) {
            const key = this.keys.at(i);
            const site: Span = this.sites.at(new Id<InstanceKey>(i));
            if (!templates.require(group.bindings, headers, key.declaration, reports)) return false;
            const rows: borrow<TypedRows> = templates.sources.at(key.declaration).rows();
            const context = bind(headers, key, site, reports);
            if (context === null) return false;
            const projection = new Projection(new Applied(key, site, inputs.end()), context);
            if (!projection.reserve(headers, group, inputs, rows, reports)) return false;
            if (!this.read(headers, rows, projection, group.bindings, reports)) return false;
        }
        return true;
    }
}
