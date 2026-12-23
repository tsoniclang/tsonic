import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Table } from "../base/table.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import { InstanceKey } from "../core/key.js";
import { Run } from "../core/run.js";
import type { Reports } from "../diagnostics/reports.js";
import { type Conversion, Range, Template } from "../instances/template.js";
import type { DeclarationId } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, Error, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import { Demands } from "../verify/demands.js";
import { Threads } from "../verify/threads.js";
import { Demand } from "./demand.js";
import { Groups } from "./groups.js";
import { Expansion, Shared } from "./instantiate.js";
import { Facts, Pending } from "./pending.js";
import { check, generic, type Source } from "./translation.js";

// The first keys in the group are the declarations. Applications refer back to those declarations
// for the effect scan. Only a reachable closed call can start expanding a template.
export class Templates {
    private definitions: PairIndex;
    private bodies: Arena<Template>;
    private shared: Shared;
    private helpers: PairIndex;
    private sources: Arena<Source>;

    constructor() {
        this.definitions = new PairIndex();
        this.bodies = new Arena<Template>();
        this.shared = new Shared();
        this.helpers = new PairIndex();
        this.sources = new Arena<Source>();
    }

    has(id: DeclarationId): boolean { return this.definitions.lookup(id.position, 0) !== null; }

    private collect(this: mut<Templates>, headers: mut<Headers>, group: mut<Demand>, pending: mut<Pending>,
        ranges: mut<Table<InstanceKey, Range>>, reports: mut<Reports>): boolean {
        const count = this.definitions.count();
        while (pending.count() < group.count()) {
            const i = pending.count();
            const id = group.at(i);
            this.shared.applications.append(group.key(i));
            const definition = this.definitions.lookup(id.position, 0);
            if (definition !== null && i >= count) {
                pending.alias(definition);
                continue;
            }
            const first = this.shared.constants.count();
            const closures = group.arrows.count();
            const conversions = rowCount(group.conversions);
            const source = check(group.bindings, headers, id, reports);
            if (reports.stopped()) return false;
            const bodies = source === null ? null : source.translate(headers, group, this.shared.constants, reports);
            if (reports.stopped()) return false;
            pending.add(closures, move(bodies));
            if (definition !== null) {
                const constants = new Run<Constant>(first, this.shared.constants.count() - first);
                const values = new Run<Conversion>(conversions, rowCount(group.conversions) - conversions);
                ranges.append(new Range(closures, constants, values));
            } else if (source !== null) this.helpers.insert(id.position, 0, this.sources.add(move(source)).position);
        }
        if (!headers.finishRequirements(reports)) return false;
        pending.published = group.count();
        this.shared.arrows.append(group.arrows);
        for (let i: uint32 = 0; i < rowCount(group.conversions); i += 1) {
            appendRow(this.shared.conversions, rowAt(group.conversions, i));
        }
        return group.contracts(headers, reports);
    }

    prove(this: mut<Templates>, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
        let group = new Demand(bindings, true);
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (headers.bodyResult(id) === null || !generic(bindings, headers, id)) continue;
            const instance = group.reserveDefinition(headers, id, reports);
            if (instance === null) return false;
            this.definitions.insert(id.position, 0, instance.position);
        }
        if (group.count() === 0) return true;
        let pending = new Pending();
        let ranges = new Table<InstanceKey, Range>();
        if (!this.collect(headers, group, pending, ranges, reports)) return false;
        const constants: borrow<Arena<Constant>> = this.shared.constants;
        const facts = new Facts(headers, group);
        const effects = pending.effects(facts, constants, constants, reports);
        if (effects === null) return false;
        const groups = new Groups(facts, effects);
        let demands = new Demands();
        let threads = new Threads();
        for (let i: uint32 = 0; i < this.definitions.count(); i += 1) {
            const open = pending.take(i);
            if (open === null) continue;
            const code = groups.check(move(open), constants, demands, threads, reports);
            if (reports.stopped()) return false;
            if (code === null || reports.hasErrors()) continue;
            const range = ranges.at(new Id<InstanceKey>(i));
            const position = this.bodies.add(new Template(move(code), constants, range));
            if (!position.same(new Id<Template>(i))) throw new Error("Missing verified template");
        }
        groups.convert(constants, demands);
        demands.solve(reports);
        return !reports.stopped() && !reports.hasErrors();
    }

    body(headers: mut<Headers>, demand: mut<Demand>, index: uint32, output: mut<Arena<Constant>>,
        reports: mut<Reports>): List<Body> | null {
        const key = demand.key(index);
        const id = key.declaration;
        const definition = this.definitions.lookup(id.position, 0);
        if (definition !== null) {
            const site = demand.requested(index);
            const template = this.bodies.at(new Id<Template>(definition));
            const expansion = new Expansion(template, this.shared, site);
            return expansion.build(headers, key, demand, output, reports);
        }
        const helper = this.helpers.lookup(id.position, 0);
        if (helper !== null) return this.sources.at(new Id<Source>(helper)).translate(headers, demand, output, reports);
        const source = check(demand.bindings, headers, id, reports);
        return source === null ? null : source.translate(headers, demand, output, reports);
    }
}
