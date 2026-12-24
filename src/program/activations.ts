import { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { EvaluationTarget } from "../core/call.js";
import type { Constant } from "../core/constant.js";
import type { InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { type borrow, is, move, type mut, type origins, type owned, type uint32 } from "../platform/core.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Specialization } from "../signatures/specialize.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { TypedRows } from "../typing/body.js";
import { Required } from "../typing/expressions.js";
import { bind } from "./applications.js";
import { Bonds } from "./bonds.js";
import { Demand, demandSearch } from "./demand.js";
import { Expansion } from "./instantiate.js";
import type { Reached } from "./private.js";
import { Applied, Requests } from "./requests.js";
import type { Templates } from "./templates.js";
import { generic, type Source, symbolic } from "./translation.js";

// One application of a generic function, with the requests that it contains.
class Applying {
    private readonly application: Applied;
    private readonly context: Specialization;
    private sites: PairIndex;
    private pending: IdList<Node>;

    constructor(application: Applied, context: Specialization) {
        this.application = application;
        this.context = context;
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

// Numbers the requests of one group. If generic functions have some too, it finds the closed applications that ask for a value.
// For that it collects what the group and the program will need, in a set of instances that nobody keeps. Whatever it finds
// wrong is found again by the group or the program.
export class Activations {
    private inputs: Requests;
    private readonly applied: boolean;
    private readonly bindings: borrow<Bindings, bindings>;
    private demand: origins<Demand, bindings>;
    private bonds: Bonds;
    private constants: Arena<Constant>;
    private visited: uint32;
    // Whether the claims of threads are answered too.
    private readonly claims: boolean;

    constructor(bindings: Bindings, first: uint32, reached: Reached) {
        this.inputs = new Requests(first);
        this.applied = reached.applied;
        this.bindings = bindings;
        this.demand = new Demand(bindings, demandSearch);
        this.bonds = new Bonds();
        this.constants = new Arena<Constant>();
        this.visited = 0;
        this.claims = reached.claims;
    }

    finish(this: owned<Activations>): Requests {
        const empty = new Requests(0);
        const inputs = move(this.inputs);
        this.inputs = move(empty);
        return move(inputs);
    }

    private operands(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, source: Source, reports: mut<Reports>): boolean {
        const first = this.inputs.end();
        this.inputs.collect(headers, group, source.declaration, source.rows());
        for (let i = first; this.applied && i < this.inputs.end(); i += 1) {
            this.inputs.at(i).lower(headers, this.demand, source.rows(), this.constants, reports);
            if (reports.stopped()) return false;
        }
        return true;
    }

    // An initializer or a question. False if the work is refused, here and in the other operations.
    fragment(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, source: Source, reports: mut<Reports>): boolean {
        if (!this.operands(headers, group, source, reports)) return false;
        if (this.applied) source.translate(headers, this.demand, this.constants, reports);
        return !reports.stopped();
    }

    definition(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, source: Source, reports: mut<Reports>): boolean {
        if (!this.operands(headers, group, source, reports)) return false;
        return !this.applied || this.demand.reserveDefinition(headers, source.declaration, reports) !== null;
    }

    private apply(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: Templates, reports: mut<Reports>): void {
        const key = this.demand.key(this.visited);
        const site = this.demand.requested(this.visited);
        const context = bind(headers, key, site, reports);
        if (context === null) return;
        const proof = templates.at(key.declaration);
        let applying = new Applying(new Applied(key, site, this.inputs.end()), context);
        let own = new Expansion(proof.template(key.declaration), proof.shared, site);
        if (own.reach(headers, key, this.demand, reports) === null) return;
        applying.ask(own.requests());
        while (true) {
            const node = applying.next();
            if (node === null) break;
            let operand = new Expansion(proof.operand(node), proof.shared, site);
            if (operand.reach(headers, key, this.demand, reports) === null) return;
            applying.ask(operand.requests());
        }
        applying.reserve(headers, group, this.inputs, templates.sources.at(key.declaration).rows(), reports);
    }

    private visit(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: mut<Templates>, reports: mut<Reports>): void {
        const key = this.demand.key(this.visited);
        const id = key.declaration;
        if (!generic(this.bindings, headers, id)) {
            templates.sources.translate(headers, this.demand, id, this.constants, reports);
            return;
        }
        if (!templates.require(this.bindings, headers, id, reports)) return;
        if (symbolic(this.bindings, headers, key)) this.bonds.define(headers, this.demand, templates.at(id), this.visited, reports);
        else this.apply(headers, group, templates, reports);
    }

    expand(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: mut<Templates>, reports: mut<Reports>): boolean {
        while (this.applied) {
            for (; this.visited < this.demand.count(); this.visited += 1) {
                this.visit(headers, group, templates, reports);
                if (reports.stopped()) return false;
            }
            if (this.claims && !this.bonds.collect(headers, this.demand, reports)) return false;
            if (this.visited === this.demand.count()) break;
        }
        return true;
    }
}
