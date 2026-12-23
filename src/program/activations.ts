import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import type { InstanceKey } from "../core/key.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Keys } from "../instances/keys.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Specialization } from "../signatures/specialize.js";
import type { Span } from "../source/span.js";
import type { TypedRows } from "../typing/body.js";
import { DirectCall, FunctionReference, Required } from "../typing/expressions.js";
import { bind, project } from "./applications.js";
import { type Demand, selectedKey } from "./demand.js";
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

    reserve(headers: mut<Headers>, group: mut<Demand>, inputs: mut<Requests>, rows: TypedRows,
        reports: mut<Reports>): boolean {
        const application = this.application;
        if (!rows.hasRequests) return true;
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            if (!is<Required>(row.meaning)) continue;
            const type = this.context.project(headers, row.type, application.site, reports);
            if (type === null) return false;
            inputs.applied(group, application, row.node, id, type);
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

    read(this: mut<Activations>, headers: mut<Headers>, rows: TypedRows, projection: Projection | null,
        bindings: Bindings, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const row = rows.expressions.at(rows.expressionAt(i));
            const form = row.meaning;
            const target = is<DirectCall>(form) ? selectedKey(form.target)
                : is<FunctionReference>(form) ? selectedKey(form.target) : null;
            if (target === null) continue;
            if (!generic(bindings, headers, target.declaration) || !written(bindings, headers, target.declaration)) continue;
            const site = projection === null ? bindings.syntax().span(row.node) : projection.application.site;
            if (!reports.admitWork(chargeSpecialization, 1, site)) return false;
            const key = projection === null ? target : project(headers, projection.context, target, site, reports);
            if (key === null) return false;
            const id = this.keys.intern(key);
            if (id.position === this.sites.count()) this.sites.append(site);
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
