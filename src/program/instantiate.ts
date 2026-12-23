import type { IdList } from "../base/id-list.js";
import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import { type EvaluationTarget, type RequirementTarget, SlotTarget } from "../core/call.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { ClosureKey, DeliveryKey, type ExternalKey, type InstanceKey, ModuleConstantKey, type InstanceId } from "../core/key.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { checks, Dimensions } from "../instances/checks.js";
import { Relocation } from "../instances/relocate.js";
import { witness } from "../instances/witnesses.js";
import { SharedFields, type Shapes } from "../instances/shared-fields.js";
import { substitute } from "../instances/substitute.js";
import { Conversion, type GroupCode, type References, type Template } from "../instances/template.js";
import { Arrows } from "../lowering/closures.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Bindings } from "../names/scopes.js";
import type { Headers } from "../signatures/completed.js";
import { hasShape, shapeField } from "../signatures/shapes.js";
import type { Specialization } from "../signatures/specialize.js";
import type { Span } from "../source/span.js";
import type { Types } from "../types/formation.js";
import type { TypeId } from "../types/type-rows.js";
import { Selected } from "../typing/targets.js";
import { bind, Methods, project, signature } from "./applications.js";
import type { Demand } from "./demand.js";
import { Externals } from "./externals.js";
import { Deliveries } from "./deliveries.js";
import { DimensionSites } from "./sites.js";

// The layouts of an instance are complete, so all types of fields are there.
class ClosedShapes implements Shapes {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly headers: borrow<Headers, headers>;

    constructor(bindings: Bindings, headers: Headers) {
        this.bindings = bindings;
        this.headers = headers;
    }

    field(type: TypeId, name: string, content: TypeId): uint32 | null {
        const field = shapeField(this.bindings, this.headers, type, name);
        return field === null || !field.type.same(content) ? null : field.position;
    }

    fits(type: TypeId, shape: TypeId): boolean { return hasShape(this.bindings, this.headers, type, shape); }
}

// What the templates of one graph share. An application here can be open.
export class Shared {
    applications: Table<InstanceKey, InstanceKey>;
    constants: Arena<Constant>;
    arrows: Arrows;
    conversions: List<Conversion>;
    externals: Externals;
    deliveries: Deliveries;

    constructor() {
        this.applications = new Table<InstanceKey, InstanceKey>();
        this.constants = new Arena<Constant>();
        this.arrows = new Arrows(0);
        this.conversions = createList<Conversion>();
        this.externals = new Externals();
        this.deliveries = new Deliveries();
    }
}

export class Expansion {
    private readonly template: borrow<Template, template>;
    private readonly shared: borrow<Shared, shared>;
    private readonly site: Span;

    constructor(template: Template, shared: Shared, site: Span) {
        this.template = template;
        this.shared = shared;
        this.site = site;
    }

    private calls(headers: mut<Headers>, context: Specialization, demand: mut<Demand>, map: mut<Relocation>,
        reports: mut<Reports>): boolean {
        const calls: borrow<IdList<InstanceKey>> = this.template.references.calls;
        for (let i: uint32 = 0; i < calls.count(); i += 1) {
            const id = calls.at(i);
            if (map.targets.lookup(id.position, 0) !== null) continue;
            const key = project(headers, context, this.shared.applications.at(id), this.site, reports);
            if (key === null) return false;
            if (key.actuals.open || (key.owner !== null && headers.types().open(key.owner))) {
                throw new Error("Open application in a closed body");
            }
            const target = demand.request(key, this.site, reports);
            if (target === null) return false;
            map.targets.insert(id.position, 0, target.position);
        }
        const externals: borrow<IdList<ExternalKey>> = this.template.references.externals;
        for (let i: uint32 = 0; i < externals.count(); i += 1) {
            const id = externals.at(i);
            if (map.externals.lookup(id.position, 0) !== null) continue;
            const key = project(headers, context, this.shared.externals.at(id), this.site, reports);
            const header = key === null ? null : signature(demand.bindings, headers, key, this.site, reports);
            if (key === null || header === null) return false;
            const target = demand.external(headers, new Selected(key.declaration, key.owner, key.actuals, header, null), reports);
            if (target === null) return false;
            map.externals.insert(id.position, 0, target.position);
        }
        return true;
    }

    // False if the work is refused.
    private types(headers: mut<Headers>, context: Specialization, demand: mut<Demand>, map: mut<Relocation>,
        reports: mut<Reports>): boolean {
        const references: borrow<References> = this.template.references;
        if (!reports.admitWork(chargeSpecialization, references.types.count(), this.site)) return false;
        for (let i: uint32 = 0; i < references.types.count(); i += 1) {
            const type = references.types.at(i);
            if (map.types.lookup(type.position, 0) !== null) continue;
            const result = context.project(headers, type, this.site, reports);
            if (result === null) return false;
            if (headers.types().open(result)) throw new Error("Open type in a closed body");
            map.types.insert(type.position, 0, result.position);
            demand.layouts.include(headers, result);
        }
        return true;
    }

    // The rows that all bodies of the group share.
    private share(types: Types, demand: mut<Demand>, map: Relocation, output: mut<Arena<Constant>>): void {
        const range = this.template.range;
        for (let i: uint32 = 0; i < range.constants.count; i += 1) {
            output.add(map.value(types, this.shared.constants.at(new Id<Constant>(range.constants.first + i))));
        }
        for (let i: uint32 = 1; i < this.template.code.count(); i += 1) {
            const arrow = new Id<ClosureKey>(range.closures + i - 1);
            demand.arrows.add(this.shared.arrows.node(arrow), map.type(this.shared.arrows.type(arrow)));
        }
        for (let i: uint32 = 0; i < range.conversions.count; i += 1) {
            const row = rowAt(this.shared.conversions, range.conversions.first + i);
            appendRow(demand.conversions, new Conversion(map.declared(row.target), map.type(row.type), row.site));
        }
    }

    // What a requirement calls in this application.
    private supplier(demand: Demand, headers: mut<Headers>, context: Specialization, target: RequirementTarget,
        reports: mut<Reports>): InstanceKey | SlotTarget | null {
        let methods = new Methods(demand.bindings, headers, context, this.site);
        return witness(methods, target, reports);
    }

    private requirements(headers: mut<Headers>, context: Specialization, demand: mut<Demand>,
        map: mut<Relocation>, reports: mut<Reports>): boolean {
        const selected: borrow<List<RequirementTarget>> = this.template.references.requirements;
        for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
            const target = rowAt(selected, i);
            if (map.witnesses.lookup(target) !== null) continue;
            const key = this.supplier(demand, headers, context, target, reports);
            if (key === null) return false;
            const answer: InstanceId | SlotTarget | null = is<SlotTarget>(key) ? key : demand.request(key, this.site, reports);
            if (answer === null) return false;
            map.witnesses.remember(target, answer);
        }
        return true;
    }

    // The slots of the bodies have all these types.
    private deliveries(headers: mut<Headers>, demand: mut<Demand>, map: mut<Relocation>, reports: mut<Reports>): boolean {
        const used: borrow<IdList<DeliveryKey>> = this.template.references.deliveries;
        for (let i: uint32 = 0; i < used.count(); i += 1) {
            const id = used.at(i);
            if (map.deliveries.lookup(id.position, 0) !== null) continue;
            const open = this.shared.deliveries.at(id);
            const key = new DeliveryKey(map.type(open.concrete), map.type(open.seen));
            if (key.concrete.same(key.seen)) continue;
            const claim = headers.shows(key.concrete, key.seen, this.site, reports);
            if (reports.stopped()) return false;
            if (claim === null) throw new Error("Missing claim for an applied interface");
            const closed = demand.deliver(headers, key, claim, this.site, reports);
            if (closed === null) return false;
            map.deliveries.insert(id.position, 0, closed.position);
        }
        return true;
    }

    private answers(key: InstanceKey, demand: Demand, map: mut<Relocation>, output: mut<Arena<Constant>>): void {
        const sites: borrow<List<EvaluationTarget>> = this.template.references.evaluations;
        for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
            const target = rowAt(sites, i);
            const answer = demand.answers.at(target.fragment, key);
            if (is<Id<ModuleConstantKey>>(answer)) map.supply(target, answer);
            else map.supply(target, output.add(answer));
        }
    }

    // The function and its arrows.
    build(headers: mut<Headers>, key: InstanceKey, demand: mut<Demand>, output: mut<Arena<Constant>>,
        reports: mut<Reports>): List<Body> | null {
        const context = bind(headers, key, this.site, reports);
        if (context === null) return null;
        const code: borrow<GroupCode> = this.template.code;
        const start = demand.layouts.count();
        const first = demand.arrows.count();
        let map = new Relocation(this.template.range, output.count(), first);
        if (!this.types(headers, context, demand, map, reports)) return null;
        if (!this.calls(headers, context, demand, map, reports)) return null;
        if (!this.requirements(headers, context, demand, map, reports)) return null;
        if (!this.deliveries(headers, demand, map, reports)) return null;
        if (!demand.expand(headers, key.declaration, start, reports)) return null;
        this.share(headers.types(), demand, map, output);
        this.answers(key, demand, map, output);
        const sites = new DimensionSites(demand.bindings, demand.externals);
        const dimensions = new Dimensions(this.shared.constants, sites, this.site);
        let bodies = createList<Body>();
        let valid = true;
        for (let i: uint32 = 0; i < code.count(); i += 1) {
            const body: borrow<Body> = code.at(i).body;
            if (!reports.admitWork(chargeSpecialization, body.rows.operations.count(), this.site)) return null;
            map.begin();
            if (checks(headers.editTypes(), body.rows, map, dimensions, reports)) {
                const shapes = new ClosedShapes(demand.bindings, headers);
                appendRow(bodies, substitute(new SharedFields(headers.types(), shapes), body, map));
            } else valid = false;
            if (reports.stopped()) return null;
        }
        if (!valid || !demand.suspending(headers, key.declaration, first, bodies, reports)) return null;
        return move(bodies);
    }
}
