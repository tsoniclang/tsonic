import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import type { EvaluationTarget } from "../core/call.js";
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
import type { Demand } from "./demand.js";
import { Applied, placeOf, Requests, resultOf } from "./requests.js";
import { Search } from "./search.js";
import type { Templates } from "./templates.js";
import type { Source } from "./translation.js";
import type { Waiting } from "./waiting.js";

// One application of a generic function, with the requests that it contains.
class Applying {
    readonly application: Applied;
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
            const target = rowAt(targets, i);
            // Nothing that runs here can come to another `code`.
            if (!target.made) this.add(target.fragment);
        }
    }

    add(this: mut<Applying>, site: NodeId): void {
        if (this.sites.insert(site.position, 0, 0) === null) this.pending.append(site);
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
            const type = this.context.project(headers, resultOf(rows, id), application.site, reports);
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
    private search: origins<Search, bindings>;

    constructor(bindings: Bindings, first: uint32, applied: boolean, claims: boolean) {
        this.inputs = new Requests(first, false);
        this.applied = applied;
        this.search = new Search(bindings, claims);
    }

    finish(this: owned<Activations>): Requests {
        const empty = new Requests(0, false);
        const inputs = move(this.inputs);
        this.inputs = move(empty);
        return move(inputs);
    }

    private operands(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, source: Source, reports: mut<Reports>): boolean {
        const first = this.inputs.end();
        this.inputs.collect(headers, group, source.declaration, source.rows());
        return this.lowered(headers, first, source, reports);
    }

    // What the requests from this one on need.
    private lowered(this: mut<Activations>, headers: mut<Headers>, first: uint32, source: Source, reports: mut<Reports>): boolean {
        for (let i = first; this.applied && i < this.inputs.end(); i += 1) {
            this.inputs.at(i).lower(headers, this.search.demand, source.rows(), this.search.constants, reports);
            if (reports.stopped()) return false;
        }
        return true;
    }

    // An initializer or a question. False if the work is refused, here and in the other operations.
    fragment(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, source: Source, reports: mut<Reports>): boolean {
        if (!this.operands(headers, group, source, reports)) return false;
        if (this.applied) source.translate(headers, this.search.demand, this.search.constants, reports);
        return !reports.stopped();
    }

    definition(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, source: Source, reports: mut<Reports>): boolean {
        if (!this.operands(headers, group, source, reports)) return false;
        return !this.applied || this.search.demand.reserveDefinition(headers, source.declaration, reports) !== null;
    }

    // Numbers the requests of one application, with those that they need.
    private reserve(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: Templates, applying: mut<Applying>,
        reports: mut<Reports>): boolean {
        const application = applying.application;
        while (true) {
            const node = applying.next();
            if (node === null) break;
            const inner = this.search.requests(headers, templates, application, node, reports);
            if (reports.stopped()) return false;
            // What is wrong in this one is found again by the group.
            if (inner !== null) applying.ask(inner);
        }
        return applying.reserve(headers, group, this.inputs, templates.sources.at(application.key.declaration).rows(), reports);
    }

    private apply(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: Templates, position: uint32,
        reports: mut<Reports>): void {
        const application = new Applied(this.search.demand.key(position), this.search.demand.requested(position), this.inputs.end());
        const context = bind(headers, application.key, application.site, reports);
        const requests = context === null ? null : this.search.requests(headers, templates, application, null, reports);
        if (context === null || requests === null) return;
        let applying = new Applying(application, context);
        applying.ask(requests);
        this.reserve(headers, group, templates, applying, reports);
    }

    // The text of one `code`, after the requests that it needs.
    private text(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: Templates, waiting: Waiting,
        reports: mut<Reports>): boolean {
        const first = this.inputs.end();
        const applied = waiting.application;
        if (applied === null) {
            const source: borrow<Source> = templates.sources.at(waiting.owner);
            this.inputs.computed(headers, group, waiting.owner, source.rows(), placeOf(source.rows(), waiting.place));
            if (!this.lowered(headers, first, source, reports)) return false;
        } else {
            const context = bind(headers, applied.key, applied.site, reports);
            if (context === null) return false;
            let applying = new Applying(new Applied(applied.key, applied.site, first), context);
            applying.add(waiting.place);
            if (!this.reserve(headers, group, templates, applying, reports)) return false;
        }
        this.inputs.markText();
        return true;
    }

    // The texts of a round, in this order.
    texts(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: Templates, waiting: List<Waiting>,
        reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < rowCount(waiting); i += 1) {
            if (!this.text(headers, group, templates, rowAt(waiting, i), reports)) return false;
        }
        return true;
    }

    expand(this: mut<Activations>, headers: mut<Headers>, group: mut<Demand>, templates: mut<Templates>, reports: mut<Reports>): boolean {
        while (this.applied) {
            const position = this.search.next(headers, templates, reports);
            if (position === null) break;
            this.apply(headers, group, templates, position, reports);
        }
        return !reports.stopped();
    }
}
