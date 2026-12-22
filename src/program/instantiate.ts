import type { IdList } from "../base/id-list.js";
import type { Arena } from "../base/arena.js";
import type { Table } from "../base/table.js";
import type { Body, BodyRows } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { InstanceKey } from "../core/key.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { checks, Dimensions } from "../instances/checks.js";
import { Relocation } from "../instances/relocate.js";
import { substitute } from "../instances/substitute.js";
import type { References, Template } from "../instances/template.js";
import { Error, type borrow, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/publication.js";
import type { Specialization } from "../signatures/specialize.js";
import type { Span } from "../source/span.js";
import { bind, project } from "./applications.js";
import type { Demand } from "./demand.js";
import { DimensionSites } from "./sites.js";

export class Expansion {
    private readonly template: borrow<Template, template>;
    private readonly applications: borrow<Table<InstanceKey, InstanceKey>, applications>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly site: Span;

    constructor(template: Template, applications: Table<InstanceKey, InstanceKey>, constants: Arena<Constant>, site: Span) {
        this.template = template;
        this.applications = applications;
        this.constants = constants;
        this.site = site;
    }

    private calls(headers: mut<Headers>, context: Specialization, demand: mut<Demand>, map: mut<Relocation>,
        reports: mut<Reports>): boolean {
        const calls: borrow<IdList<InstanceKey>> = this.template.references.calls;
        for (let i: uint32 = 0; i < calls.count(); i += 1) {
            const id = calls.at(i);
            if (map.targets.lookup(id.position, 0) !== null) continue;
            const key = project(headers, context, this.applications.at(id), this.site, reports);
            if (key === null) return false;
            if (key.actuals.open || (key.owner !== null && headers.types().open(key.owner))) {
                throw new Error("Open application in a closed body");
            }
            const target = demand.request(key, this.site, reports);
            if (target === null) return false;
            map.targets.insert(id.position, 0, target.position);
        }
        return true;
    }

    build(headers: mut<Headers>, key: InstanceKey, demand: mut<Demand>, output: mut<Arena<Constant>>,
        reports: mut<Reports>): Body | null {
        const context = bind(headers, key, this.site, reports);
        if (context === null) return null;
        const references: borrow<References> = this.template.references;
        const rows: borrow<BodyRows> = this.template.code.body.rows;
        if (!reports.admitWork(chargeSpecialization, rows.operations.count(), this.site)) return null;
        if (!reports.admitWork(chargeSpecialization, references.types.count(), this.site)) return null;
        const start = demand.layouts.count();
        let map = new Relocation(this.template.constants, output.count());
        for (let i: uint32 = 0; i < references.types.count(); i += 1) {
            const type = references.types.at(i);
            if (map.types.lookup(type.position, 0) !== null) continue;
            const result = context.project(headers, type, this.site, reports);
            if (result === null) return null;
            if (headers.types().open(result)) throw new Error("Open type in a closed body");
            map.types.insert(type.position, 0, result.position);
            demand.layouts.include(headers, result);
        }
        const sites = new DimensionSites(demand.bindings.syntax());
        const dimensions = new Dimensions(this.constants, sites, this.site);
        if (!checks(headers.editTypes(), rows, map, dimensions, reports)) return null;
        if (!this.calls(headers, context, demand, map, reports)) return null;
        if (!demand.expand(headers, key.declaration, start, reports)) return null;
        return substitute(headers.types(), this.template, map, this.constants, output);
    }
}
