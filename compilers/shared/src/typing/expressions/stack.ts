import { Probe } from "../context/attempt.js";
import { Request } from "../choices/operands.js";
import { Overloads } from "../inference/overloads.js";
import { PartialCall } from "../inputs/callee.js";
import { ResourceUse } from "../resources/resources.js";
import { CallableHeader } from "../../signatures/types/publication.js";
import { spelling } from "../../names/declarations/declaration.js";
import { ungroup } from "../../names/modules/resolution.js";
import { Index, Member } from "../../syntax/nodes/expression.js";
import { IdList } from "../../base/identity/list.js";
import { type owned, move, type mut, type uint32, type ImplicitlyCopyable, is } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypedExpression, type ExpressionId, DirectCall, Faulty } from "../rows/expressions.js";
import { type Task, Method, ReceiverChoice, FirstElement, Listed, Ready } from "./tasks.js";
import { Peers } from "../values/peers.js";
import { issueCALL06, issueSIG01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Kind, kindVoid } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { Collection, measured, placed, wanted, lentElement } from "../collections/arrays.js";
import { DeclaredCall, Invocation, OpenCall, type Selection } from "../calls/calls.js";
import type { Context } from "../context/context.js";
import { faulty } from "../places/findings.js";
import { Apply } from "../calls/application.js";
import { domainFloat64, type NumericDomain } from "../../names/declarations/standard.js";
import { elementNode, sourceElement, spreadAt, spreadIn, SpreadList, spreads } from "../collections/spread.js";

const emptyList =
    "Empty brackets do not say the type of the elements. Write the type of the place, as in const names: string[] = [];";

// The element that has been evaluated before the others.
class Known implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly position: uint32;

    constructor(id: ExpressionId, position: uint32) {
        this.id = id;
        this.position = position;
    }
}

// A trial of a record and a trial of a receiver can contain one another.
class Preview {
    readonly trial: Probe;
    readonly failing: boolean;

    constructor(context: mut<Context>, rows: TypedRows, failing: boolean, reports: mut<Reports>) {
        this.trial = new Probe(context, rows, reports);
        this.failing = failing;
    }
}

// Look through fields, never through a call or into a key.
function projected(context: Context, base: NodeId): boolean {
    const syntax = context.bindings.syntax();
    let node = base;
    while (true) {
        const data = syntax.production(node);
        if (!is<Member>(data)) {
            return is<Index>(data);
        }
        if (spelling(syntax, data.name.of(node)) === "value") {
            return true;
        }
        node = ungroup(syntax, data.receiver.of(node));
    }
}

function changes(context: Context, header: CallableHeader, extension: boolean): boolean {
    if (extension) {
        const types = context.headers.types();
        return types.parameterCount(header.signature) !== 0 && types.parameterAccess(header.signature, 0).mutable();
    }
    const access = header.receiver;
    return access !== null && access.mutable();
}

// Null only for a family that needs the actual arguments to settle the mode.
function mode(context: Context, rows: TypedRows, call: Invocation, target: Selection | null): boolean | null {
    const extension = call.base !== null;
    if (is<ResourceUse>(target)) {
        return target.changesReceiver();
    }
    if (is<DeclaredCall>(target)) {
        return changes(context, target.target.header, extension);
    }
    if (is<PartialCall>(target)) {
        return changes(context, target.pattern.header, extension);
    }
    if (is<OpenCall>(target)) {
        const header = context.headers.at(target.declaration);
        return is<CallableHeader>(header) && changes(context, header, extension);
    }
    if (!is<Overloads>(target)) {
        return false;
    }
    let reads = false;
    let writes = false;
    for (let i: uint32 = 0; i < target.count(); i += 1) {
        const header = context.headers.at(target.choice(context.bindings, rows, i).declaration);
        if (is<CallableHeader>(header) && changes(context, header, extension)) {
            writes = true;
        } else {
            reads = true;
        }
        if (reads && writes) {
            return null;
        }
    }
    return writes;
}

// What waits while one expression is being checked. A task puts the tasks for its operands on top and takes their results.
export class Stack {
    private pending: List<Task>;
    private probes: List<Preview>;
    failing: boolean;
    results: IdList<TypedExpression>;
    peers: Peers;
    // The receiver of the member that is being read.
    base: NodeId | null;

    constructor() {
        this.pending = createList<Task>();
        this.probes = createList<Preview>();
        this.failing = false;
        this.results = new IdList<TypedExpression>();
        this.peers = new Peers();
        this.base = null;
    }

    push(this: mut<Stack>, task: owned<Task>): void {
        appendRow(this.pending, move(task));
    }
    empty(): boolean {
        return rowCount(this.pending) === 0;
    }
    next(this: mut<Stack>): Task {
        return popRow(this.pending);
    }

    probe(this: mut<Stack>, context: mut<Context>, rows: TypedRows, reports: mut<Reports>): void {
        appendRow(this.probes, new Preview(context, rows, this.failing, reports));
    }

    discard(this: mut<Stack>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): boolean {
        const preview = popRow(this.probes);
        this.failing = preview.failing;
        return preview.trial.discard(context, rows, reports);
    }

    stop(this: mut<Stack>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        while (rowCount(this.probes) !== 0) {
            this.discard(context, rows, reports);
        }
    }

    method(
        this: mut<Stack>,
        context: mut<Context>,
        rows: TypedRows,
        method: Method,
        receiver: NodeId,
        reports: mut<Reports>,
    ): void {
        const root = ungroup(context.bindings.syntax(), receiver);
        this.base = root;
        const preview = projected(context, root);
        if (preview) {
            this.probe(context, rows, reports);
        }
        this.push(preview ? new Method(method.invocation, method.callee, method.name, receiver) : method);
        this.push(new Request(receiver, null, false));
    }

    // Select by the type of the read form. Only the selected place enters the body.
    replay(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        method: Method,
        apply: Apply | null,
        reports: mut<Reports>,
    ): boolean {
        const receiver = method.preview;
        if (receiver === null) {
            return false;
        }
        const writing = apply === null ? false : mode(context, rows, apply.invocation, apply.target);
        this.discard(context, rows, reports);
        const actual = new Method(method.invocation, method.callee, method.name, null);
        if (writing === null) {
            // The exclusive form lets overload resolution consider writable candidates.
            this.probe(context, rows, reports);
            this.push(new ReceiverChoice(actual, receiver, apply !== null && apply.invocation.base !== null));
        }
        this.base = ungroup(context.bindings.syntax(), receiver);
        this.push(actual);
        this.push((writing ?? true) ? Request.destination(receiver) : new Request(receiver, null, false));
        return true;
    }

    chosen(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        task: ReceiverChoice,
        reports: mut<Reports>,
    ): void {
        const result = rows.expressions.at(this.results.pop()).meaning;
        const exclusive = is<DirectCall>(result) && changes(context, result.target.header, task.extension);
        this.discard(context, rows, reports);
        this.base = ungroup(context.bindings.syntax(), task.receiver);
        this.push(task.method);
        this.push(exclusive ? Request.destination(task.receiver) : new Request(task.receiver, null, false));
    }

    // The last results, in their order.
    last(this: mut<Stack>, count: uint32): IdList<TypedExpression> {
        const rest = this.results.count() - count;
        let taken = new IdList<TypedExpression>();
        for (let position: uint32 = 0; position < count; position += 1) {
            taken.append(this.results.at(rest + position));
        }
        this.results.truncate(rest);
        return move(taken);
    }

    // `[a, b]`. Without a type from its place, the first element that is no bare number gives the type of all.
    literal(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        listed: Listed,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        const count = data.elements.count;
        const array = wanted(context.headers.types(), request.expected);
        const several = spreads(syntax, node, data);
        if (array !== null) {
            const list = several ? spreadIn(context, node, array, reports) : null;
            if (several) {
                this.elements(context, rows, listed, list, null);
            } else {
                this.elements(context, rows, listed, placed(context, node, array, count, reports), null);
            }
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
            if (reports.stopped()) {
                return;
            }
            if (number === null) {
                this.push(new FirstElement(listed, i));
                this.push(request.child(elementNode(syntax, element), null));
                return;
            }
            if (domain === null || number.same(domainFloat64)) {
                domain = number;
            }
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

    alike(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        first: FirstElement,
        reports: mut<Reports>,
    ): void {
        const id = this.results.pop();
        const value: TypedExpression = rows.expressions.at(id);
        const nothing = context.headers.types().kind(value.type).same(kindVoid);
        if (nothing) {
            reports.report(Finding.plain(issueSIG01, context.bindings.syntax().span(value.node), null));
        }
        const node = first.array.request.node;
        const data = first.array.data;
        const syntax = context.bindings.syntax();
        const source = spreadAt(syntax, syntax.child(node, data.elements.first + first.position));
        const element =
            nothing || is<Faulty>(value.meaning) ? null : source ? sourceElement(context, value, reports) : value.type;
        const known = new Known(id, first.position);
        if (element === null) {
            this.elements(context, rows, first.array, null, known);
        } else {
            this.formed(context, rows, first.array, element, known);
        }
    }

    // The elements have this type, and the place asks for nothing more.
    private formed(
        this: mut<Stack>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        listed: Listed,
        element: TypeId,
        known: Known | null,
    ): void {
        const data = listed.data;
        const several = spreads(context.bindings.syntax(), listed.request.node, data);
        const list = several ? SpreadList.of(context, element) : null;
        if (list !== null) {
            this.elements(context, rows, listed, list, known);
        } else {
            const target = measured(context, element, data.elements.count);
            this.elements(context, rows, listed, target, known);
        }
    }

    private elements(
        this: mut<Stack>,
        context: Context,
        rows: mut<TypedRows>,
        listed: Listed,
        target: Collection | SpreadList | null,
        known: Known | null,
    ): void {
        const request = listed.request;
        const data = listed.data;
        const node = request.node;
        if (target === null) {
            this.results.append(faulty(context, rows, node));
            return;
        }
        const invocation = new Invocation(node, node, data.elements, null);
        this.push(new Apply(invocation, target));
        const lent = is<SpreadList>(target) ? target.lent : null;
        const inside = is<SpreadList>(target) ? target.input.type : target.input.type;
        for (let i = data.elements.count; i > 0; i -= 1) {
            if (known !== null && known.position === i - 1) {
                this.push(new Ready(known.id));
            } else {
                const syntax = context.bindings.syntax();
                const written = syntax.child(node, data.elements.first + i - 1);
                const type = lent !== null && spreadAt(syntax, written) ? lent : inside;
                this.push(request.child(elementNode(syntax, written), type));
            }
        }
    }
}
