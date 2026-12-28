import { IdList } from "../../base/identity/list.js";
import { move, type mut, type uint32, type ImplicitlyCopyable, is } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypedExpression, type ExpressionId, Faulty } from "../rows/expressions.js";
import { type Task, FirstElement, Listed, Ready } from "./tasks.js";
import { Peers } from "../values/peers.js";
import { issueCALL06, issueSIG01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Kind, kindVoid } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { Collection, measured, placed, wanted, lentElement } from "../collections/arrays.js";
import { Invocation } from "../calls/calls.js";
import type { Context } from "../context/context.js";
import { faulty } from "../places/findings.js";
import { Apply } from "../calls/application.js";
import { domainFloat64, type NumericDomain } from "../../names/declarations/standard.js";
import { elementNode, sourceElement, spreadAt, spreadIn, SpreadList, spreads } from "../collections/spread.js";

const emptyList = "Empty brackets do not say the type of the elements. Write the type of the place, as in const names: string[] = [];";

// The element that has been evaluated before the others.
class Known implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly position: uint32;

    constructor(id: ExpressionId, position: uint32) {
        this.id = id;
        this.position = position;
    }
}

// What waits while one expression is being checked. A task puts the tasks for its operands on top and takes their results.
export class Stack {
    private pending: List<Task>;
    results: IdList<TypedExpression>;
    // How many checked operations there have been.
    checks: uint32;
    peers: Peers;
    // The receiver of the member that is being read.
    base: NodeId | null;

    constructor() {
        this.pending = createList<Task>();
        this.results = new IdList<TypedExpression>();
        this.checks = 0;
        this.peers = new Peers();
        this.base = null;
    }

    push(this: mut<Stack>, task: Task): void { appendRow(this.pending, task); }
    empty(): boolean { return rowCount(this.pending) === 0; }
    next(this: mut<Stack>): Task { return popRow(this.pending); }

    // The last results, in their order.
    last(this: mut<Stack>, count: uint32): IdList<TypedExpression> {
        const rest = this.results.count() - count;
        let taken = new IdList<TypedExpression>();
        for (let position: uint32 = 0; position < count; position += 1) taken.append(this.results.at(rest + position));
        this.results.truncate(rest);
        return move(taken);
    }

    // `[a, b]`. Without a type from its place, the first element that is no bare number gives the type of all.
    literal(this: mut<Stack>, context: mut<Context>, rows: mut<TypedRows>, listed: Listed,
        reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        const count = data.elements.count;
        const array = wanted(context.headers.types(), request.expected);
        const several = spreads(syntax, node, data);
        if (array !== null) {
            const list = several ? spreadIn(context, node, array, reports) : null;
            if (several) this.elements(context, rows, listed, list, null);
            else this.elements(context, rows, listed, placed(context, node, array, count, reports), null);
            return;
        }
        const lent = lentElement(context.headers.types(), request.expected);
        if (lent !== null) {
            this.formed(context, rows, listed, lent, null);
            return;
        }
        let domain: NumericDomain | null = null;
        for (let i: uint32 = 0; i < count; i += 1) {
            const element = syntax.child(node, data.elements.first + i);
            const number = spreadAt(syntax, element) ? null : this.peers.inspect(syntax, element, reports);
            if (reports.stopped()) return;
            if (number === null) {
                this.push(new FirstElement(listed, i));
                this.push(request.child(elementNode(syntax, element), null));
                return;
            }
            if (domain === null || number.same(domainFloat64)) domain = number;
        }
        if (domain === null) {
            reports.report(Finding.hinted(issueCALL06, syntax.span(node), null, emptyList));
            this.results.append(faulty(context, rows, node));
            return;
        }
        const element = context.headers.types().existingPrimitive(new Kind(domain));
        const target = measured(context, element, count);
        this.elements(context, rows, listed, target, null);
    }

    alike(this: mut<Stack>, context: mut<Context>, rows: mut<TypedRows>, first: FirstElement, reports: mut<Reports>): void {
        const id = this.results.pop();
        const value: TypedExpression = rows.expressions.at(id);
        const nothing = context.headers.types().kind(value.type).same(kindVoid);
        if (nothing) reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(value.node), null));
        const node = first.array.request.node;
        const data = first.array.data;
        const syntax = context.bindings.syntax();
        const source = spreadAt(syntax, syntax.child(node, data.elements.first + first.position));
        const element = nothing || is<Faulty>(value.meaning) ? null : source ? sourceElement(context, value, reports) : value.type;
        const known = new Known(id, first.position);
        if (element === null) this.elements(context, rows, first.array, null, known);
        else this.formed(context, rows, first.array, element, known);
    }

    // The elements have this type, and the place asks for nothing more.
    private formed(this: mut<Stack>, context: mut<Context>, rows: mut<TypedRows>, listed: Listed, element: TypeId, known: Known | null): void {
        const data = listed.data;
        const several = spreads(context.bindings.syntax(), listed.request.node, data);
        const list = several ? SpreadList.of(context, element) : null;
        if (list !== null) this.elements(context, rows, listed, list, known);
        else {
            const target = measured(context, element, data.elements.count);
            this.elements(context, rows, listed, target, known);
        }
    }

    private elements(this: mut<Stack>, context: Context, rows: mut<TypedRows>, listed: Listed,
        target: Collection | SpreadList | null, known: Known | null): void {
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        if (target === null) {
            this.results.append(faulty(context, rows, node));
            return;
        }
        const invocation = new Invocation(node, node, data.elements, request.checked, null);
        const prior = this.checks;
        this.push(new Apply(invocation, target, prior));
        const lent = is<SpreadList>(target) ? target.lent : null;
        const inside = is<SpreadList>(target) ? target.input.type : target.input.type;
        for (let i = data.elements.count; i > 0; i -= 1) {
            if (known !== null && known.position === i - 1) this.push(new Ready(known.id));
            else {
                const syntax = context.bindings.syntax();
                const written = syntax.child(node, data.elements.first + i - 1);
                const type = lent !== null && spreadAt(syntax, written) ? lent : inside;
                this.push(request.child(elementNode(syntax, written), type));
            }
        }
    }
}
