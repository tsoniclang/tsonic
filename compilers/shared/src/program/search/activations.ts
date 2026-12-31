import type { BodyStamps } from "../../core/bodies/structure.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { EvaluationTarget } from "../../core/operations/call.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, move, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Specialization } from "../../signatures/headers/specialize.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Required } from "../../typing/rows/expressions.js";
import { bind } from "../projection/applications.js";
import type { Demand } from "../applications/demand.js";
import { Applied, AppliedRequests, type Requests, WrittenRequest, requestOrder } from "../templates/requests.js";
import { Search, type SearchInputs } from "./search.js";
import { BodyOutput, type Source } from "../applications/translation.js";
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
            if (!target.made) {
                this.add(target.fragment);
            }
        }
    }

    add(this: mut<Applying>, site: NodeId): void {
        if (this.sites.insert(site.position, 0, 0) === null) {
            this.pending.append(site);
        }
    }

    // A required value has a body of its own, which can ask for others.
    next(this: mut<Applying>): NodeId | null {
        return this.pending.count() === 0 ? null : this.pending.pop();
    }

    private selected(syntax: Syntax, rows: TypedRows, body: uint32, result: mut<List<WrittenRequest>>): uint32 {
        for (let i: uint32 = 0; rows.hasRequests && i < rows.expressions.count(); i += 1) {
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            if (!is<Required>(row.meaning) || this.sites.lookup(row.node.position, 0) === null) {
                continue;
            }
            appendRow(result, new WrittenRequest(syntax, rows, body, id));
        }
        let next = body + 1;
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
            next = this.selected(syntax, rowAt(rows.arrows, i).rows, next, result);
        }
        return next;
    }

    reserve(
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<AppliedRequests>,
        rows: TypedRows,
        reports: mut<Reports>,
    ): boolean {
        const application = this.application;
        let selected = createList<WrittenRequest>();
        this.selected(group.bindings.syntax(), rows, 0, selected);
        const order = requestOrder(selected);
        for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
            const input = rowAt(selected, order.at(i));
            const type = this.context.project(headers, input.type, application.site, reports);
            if (type === null) {
                return false;
            }
            const source = headers.types().calculations.input(input.node);
            const term = source === null ? null : this.context.project(headers, source, application.site, reports);
            if (source !== null && term === null) {
                return false;
            }
            inputs.add(group, application, input.node, type, term);
        }
        return true;
    }
}

// Finds the closed applications of generic functions that ask for a value, and numbers their requests after those of the bodies.
// For that it collects what the group and the program will need, in a set of instances that nobody keeps. Whatever it finds wrong is
// found again by the group or the program.
export class Activations {
    private readonly inputs: borrow<Requests, inputs>;
    private applied: AppliedRequests;
    // The next request that this set has not followed. The sources come in the order in which their requests have numbers.
    private next: uint32;
    private search: origins<Search, bindings>;

    constructor(bindings: Bindings, inputs: Requests, first: uint32) {
        this.inputs = inputs;
        this.applied = new AppliedRequests(inputs.end());
        this.next = first;
        this.search = new Search(bindings);
    }

    finish(this: owned<Activations>): AppliedRequests {
        const empty = new AppliedRequests(0);
        const applied = move(this.applied);
        this.applied = move(empty);
        return move(applied);
    }

    // What the requests of this source need.
    private operands(
        this: mut<Activations>,
        headers: mut<Headers>,
        source: Source,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        while (this.next < this.inputs.end()) {
            const origin = this.inputs.at(this.next).origin;
            if (!origin.owner.same(source.declaration)) {
                break;
            }
            this.next += 1;
            let output = new BodyOutput(this.search.constants, stamps);
            origin.lower(headers, this.search.demand, source.rows(), output, reports);
            if (reports.stopped()) {
                return false;
            }
        }
        return true;
    }

    // An initializer or a question. False if the work is refused, here and in the other operations.
    fragment(
        this: mut<Activations>,
        headers: mut<Headers>,
        source: Source,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        if (!this.operands(headers, source, reports, stamps)) {
            return false;
        }
        let output = new BodyOutput(this.search.constants, stamps);
        source.translate(headers, this.search.demand, output, reports);
        return !reports.stopped();
    }

    definition(
        this: mut<Activations>,
        headers: mut<Headers>,
        source: Source,
        reports: mut<Reports>,
        stamps: mut<BodyStamps>,
    ): boolean {
        return (
            this.operands(headers, source, reports, stamps) &&
            this.search.demand.reserveDefinition(headers, source.declaration, reports) !== null
        );
    }

    // Numbers the requests of one application, with those that they need.
    private reserve(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        applying: mut<Applying>,
        reports: mut<Reports>,
    ): boolean {
        const application = applying.application;
        while (true) {
            const node = applying.next();
            if (node === null) {
                break;
            }
            const inner = this.search.requests(headers, inputs, application, node, reports);
            if (reports.stopped()) {
                return false;
            }
            // What is wrong in this one is found again by the group.
            if (inner !== null) {
                applying.ask(inner);
            }
        }
        return applying.reserve(
            headers,
            group,
            this.applied,
            inputs.templates.sources.at(application.key.declaration()).rows(),
            reports,
        );
    }

    private apply(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        position: uint32,
        reports: mut<Reports>,
    ): void {
        const application = new Applied(this.search.demand.key(position), this.search.demand.requested(position));
        const context = bind(headers, application.key, application.site, reports);
        const requests = context === null ? null : this.search.requests(headers, inputs, application, null, reports);
        if (context === null || requests === null) {
            return;
        }
        let applying = new Applying(application, context);
        applying.ask(requests);
        this.reserve(headers, group, inputs, applying, reports);
    }

    // The text of one `code`, and the requests that it needs.
    private text(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        waiting: Waiting,
        reports: mut<Reports>,
    ): boolean {
        const applied = waiting.application;
        if (applied === null) {
            return this.operands(headers, inputs.templates.sources.at(waiting.owner), reports, inputs.stamps);
        }
        const context = bind(headers, applied.key, applied.site, reports);
        if (context === null) {
            return false;
        }
        let applying = new Applying(applied, context);
        applying.add(waiting.place);
        return this.reserve(headers, group, inputs, applying, reports);
    }

    // The texts of a round, in this order.
    texts(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        waiting: List<Waiting>,
        reports: mut<Reports>,
    ): boolean {
        for (let i: uint32 = 0; i < rowCount(waiting); i += 1) {
            if (!this.text(headers, group, inputs, rowAt(waiting, i), reports)) {
                return false;
            }
        }
        return true;
    }

    expand(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        reports: mut<Reports>,
    ): boolean {
        while (true) {
            const position = this.search.next(headers, inputs, reports);
            if (position === null) {
                break;
            }
            this.apply(headers, group, inputs, position, reports);
        }
        return !reports.stopped();
    }

    // Also what only a claim of a thread asks for. The program has these methods too, and it checks what earlier groups had.
    expandAll(
        this: mut<Activations>,
        headers: mut<Headers>,
        group: mut<Demand>,
        inputs: mut<SearchInputs>,
        earlier: List<Applied>,
        reports: mut<Reports>,
    ): boolean {
        for (let i: uint32 = 0; i < rowCount(earlier); i += 1) {
            const row = rowAt(earlier, i);
            this.search.demand.review(row.key, row.site, reports);
        }
        while (this.expand(headers, group, inputs, reports)) {
            if (!this.search.answer(headers, reports)) {
                break;
            }
        }
        return !reports.stopped();
    }
}
