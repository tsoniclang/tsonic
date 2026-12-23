import type { IdList } from "../base/id-list.js";
import type { Declaration, DeclarationId } from "../names/declaration.js";
import type { Bounds } from "../typing/bounds.js";
import type { Activations } from "./activations.js";
import type { Operand, Requests } from "./requests.js";
import type { Body } from "../core/body.js";
import { type List } from "../platform/list.js";
import { type Source, symbolic, written } from "./translation.js";
import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import type { Constant } from "../core/constant.js";
import { ClosureKey, InstanceKey } from "../core/key.js";
import { issueDROP03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { GroupCode } from "../instances/template.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/completed.js";
import { Routine } from "../syntax/declaration.js";
import type { Selected } from "../typing/targets.js";
import type { Effects } from "../verify/effects.js";
import { Demands } from "../verify/demands.js";
import { Threads } from "../verify/threads.js";
import { publish, publishClosure } from "./declarations.js";
import { Bonds } from "./bonds.js";
import { Demand } from "./demand.js";
import { Groups } from "./groups.js";
import { ProgramRows } from "./program.js";
import { Facts, Pending } from "./pending.js";
import { Expansion } from "./instantiate.js";
import { Templates } from "./templates.js";

// The function, then its arrows in the order of their numbers.
function deliver(bindings: Bindings, facts: Facts, target: Selected, code: owned<GroupCode>, rows: mut<ProgramRows>): void {
    let rest = move(code);
    publish(bindings, facts.headers, target, rest.take(), rows);
    while (rest.count() !== 0) {
        const arrow = new Id<ClosureKey>(rows.closures.count());
        const type = facts.demand.arrows.type(arrow);
        publishClosure(facts.headers, facts.demand.arrows.node(arrow), type, rest.take(), rows);
    }
}

export class Bodies {
    private pending: Pending;
    // The constants of bodies that are only checked.
    private hidden: Arena<Constant>;
    private templates: Templates;
    private bonds: Bonds;

    constructor() {
        this.pending = new Pending();
        this.hidden = new Arena<Constant>();
        this.templates = new Templates();
        this.bonds = new Bonds();
    }

    private drain(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, constants: mut<Arena<Constant>>,
        reports: mut<Reports>): boolean {
        while (this.pending.count() < demand.count()) {
            const first = demand.arrows.count();
            const key = demand.key(this.pending.count());
            if (symbolic(demand.bindings, headers, key)) {
                // Only the thread rule asks for the definition of something generic. Its template has the answer.
                if (!this.templates.require(demand.bindings, headers, key.declaration, reports)
                    || !this.bonds.define(headers, demand, this.templates.at(key.declaration), this.pending.count(), reports)) return false;
                this.pending.add(first, null);
                continue;
            }
            const bodies = this.templates.body(headers, demand, this.pending.count(), constants, reports);
            if (reports.stopped()) return false;
            this.pending.add(first, move(bodies));
        }
        return true;
    }

    prove(this: mut<Bodies>, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
        return this.templates.prove(bindings, headers, reports);
    }

    // All request ids precede the first callee. Neither arrows nor calls can change their order.
    fragment(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, source: Source,
        rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        const arrows = demand.arrows.count();
        const body = source.translate(headers, demand, rows.constants, reports);
        if (body === null) return false;
        this.pending.add(arrows, move(body));
        return true;
    }

    select(this: mut<Bodies>, bindings: Bindings, headers: Headers): void { this.templates.sources.select(bindings, headers); }
    selected(): IdList<Declaration> { return this.templates.sources.selected(); }
    applied(): boolean { return this.templates.sources.applied; }

    // A request that failed can have left bodies behind.
    begin(this: mut<Bodies>): void {
        this.templates.retain(false);
        this.pending = new Pending();
        this.bonds = new Bonds();
    }

    expand(this: mut<Bodies>, headers: mut<Headers>, group: mut<Demand>, inputs: mut<Requests>,
        keys: mut<Activations>, reports: mut<Reports>): boolean {
        return keys.expand(headers, group, inputs, this.templates, reports);
    }

    appliedOperand(this: mut<Bodies>, headers: mut<Headers>, group: mut<Demand>, input: Operand,
        rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        const first = group.arrows.count();
        const proof = this.templates.at(input.owner);
        const closed = new Expansion(proof.operand(input.site), proof.shared, group.requested(input.root.position));
        const key = group.key(input.root.position);
        const body = closed.build(headers, key, group, rows.constants, reports);
        if (body === null) return false;
        this.pending.add(first, move(body));
        return true;
    }

    bounds(check: Bounds, reports: mut<Reports>): boolean { return this.templates.sources.bounds(check, reports); }

    prepare(this: mut<Bodies>, bindings: Bindings, headers: mut<Headers>, id: DeclarationId, reports: mut<Reports>): boolean {
        return this.templates.sources.ensure(bindings, headers, id, reports);
    }

    has(id: DeclarationId): boolean { return this.templates.sources.has(id); }
    source(id: DeclarationId): borrow<Source, this> { return this.templates.sources.at(id); }

    operand(this: mut<Bodies>, first: uint32, group: owned<List<Body>>): void {
        this.pending.add(first, move(group));
    }

    // Failure aborts compilation. Only a successful group may pass this queue to another request.
    verifyRequests(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, rows: mut<ProgramRows>,
        reports: mut<Reports>): boolean {
        const before = reports.findingCount();
        this.templates.retain(true);
        if (!this.publish(headers, demand, rows, reports)) return false;
        if (!this.complete(headers, demand, false, reports) || !demand.contracts(headers, reports)) return false;
        this.templates.retain(false);
        if (reports.findingCount() !== before) return false;
        this.finish(before, headers, demand, rows, reports);
        this.pending = new Pending();
        this.bonds = new Bonds();
        return !reports.stopped() && reports.findingCount() === before;
    }

    private publish(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, rows: mut<ProgramRows>,
        reports: mut<Reports>): boolean {
        if (!this.drain(headers, demand, rows.constants, reports)) return false;
        this.pending.published = demand.close();
        demand.publish(headers, rows);
        return true;
    }

    collect(this: mut<Bodies>, bindings: Bindings, headers: mut<Headers>, demand: mut<Demand>,
        rows: mut<ProgramRows>, reports: mut<Reports>): boolean {
        if (!this.publish(headers, demand, rows, reports)) return false;
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!written(bindings, headers, id) || this.templates.has(id)) continue;
            if (demand.reserveDefinition(headers, id, reports) === null) return false;
        }
        return this.complete(headers, demand, true, reports);
    }

    // A method can bring new types, and those have methods too. Their rows stay outside the published prefix.
    // The claims of all sources are answered once, with the program.
    private complete(this: mut<Bodies>, headers: mut<Headers>, demand: mut<Demand>, last: boolean, reports: mut<Reports>): boolean {
        let constants = new Arena<Constant>();
        while (true) {
            if (!this.drain(headers, demand, constants, reports) || !headers.contained(demand.bindings, reports)
                || !demand.rely(headers, reports)) return false;
            if (last && !this.bonds.collect(headers, demand, this.templates, reports)) return false;
            if (this.pending.count() === demand.count()) break;
        }
        this.hidden = move(constants);
        return true;
    }

    finish(this: mut<Bodies>, before: uint32, headers: Headers, demand: Demand,
        rows: mut<ProgramRows>, reports: mut<Reports>): void {
        const bindings: borrow<Bindings> = demand.bindings;
        const facts = new Facts(headers, demand);
        const effects = this.pending.effects(facts, rows.constants, this.hidden, reports);
        if (effects === null) return;
        const groups = new Groups(facts, effects);
        let demands = new Demands();
        let threads = new Threads();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const open = this.pending.take(i);
            if (open === null) continue;
            const published = i < this.pending.published;
            const code = groups.check(move(open), published ? rows.constants : this.hidden, demands, threads, reports);
            if (reports.stopped()) return;
            if (code === null || !published || reports.findingCount() !== before) continue;
            const target = demand.selected(i);
            deliver(bindings, facts, target, move(code), rows);
        }
        groups.convert(rows.constants, demands);
        this.bonds.apply(threads);
        if (this.hooks(bindings, demand, effects, reports) && demands.solve(reports)) threads.solve(reports);
    }

    // A cleanup method lets no error out. Nobody could catch it.
    private hooks(bindings: Bindings, demand: Demand, effects: Effects, reports: mut<Reports>): boolean {
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const id = demand.at(i);
            if (!demand.layouts.hooked(id) || !effects.written(effects.row(new Id<InstanceKey>(i)))) continue;
            const node = bindings.definition(id);
            const data = syntax.production(node);
            if (!is<Routine>(data) || data.body === null) throw new Error("Expected the block of a cleanup method");
            const block = syntax.span(data.body.of(node));
            if (!reports.report(Finding.plain(issueDROP03, block, demand.layouts.definition(id)))) return false;
        }
        return true;
    }
}
