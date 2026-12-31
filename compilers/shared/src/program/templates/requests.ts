import { SlashLiteral } from "../../syntax/nodes/pattern.js";
import { answerKey } from "../projection/answers.js";
import type { Body } from "../../core/bodies/body.js";
import { Arrows } from "../../lowering/expressions/closures.js";
import { Fragment } from "../../lowering/frame/required.js";
import { LoweringInputs, gather, operand } from "../../lowering/statements/lower.js";
import { operandRows, Range } from "../../typing/context/requests.js";
import { ResolvedTargets } from "../applications/targets.js";
import { Id } from "../../base/identity/id.js";
import { OrderedPositions } from "../../base/order/order.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type InstanceId, type InstanceKey, ModuleConstantKey } from "../../core/storage/key.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    ArrowValue,
    DirectCall,
    type ExpressionId,
    Required,
    type TypedExpression,
    ValueCall,
} from "../../typing/rows/expressions.js";
import type { Demand } from "../applications/demand.js";
import type { BodyOutput } from "../applications/translation.js";

export class Applied implements ImplicitlyCopyable {
    readonly key: InstanceKey;
    readonly site: Span;

    constructor(key: InstanceKey, site: Span) {
        this.key = key;
        this.site = site;
    }

    attach(before: uint32, reports: mut<Reports>): boolean {
        if (reports.stopped()) {
            return false;
        }
        let sites = createList<Span>();
        appendRow(sites, this.site);
        return reports.attachRequests(before, move(sites));
    }
}

// A body with its arrows, each before the ones inside it.
function bodyCount(rows: TypedRows): uint32 {
    let count: uint32 = 1;
    for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
        count += bodyCount(rowAt(rows.arrows, i).rows);
    }
    return count;
}

export function bodyAt(rows: TypedRows, position: uint32): borrow<TypedRows, rows> {
    let rest = position;
    if (rest === 0) {
        return rows;
    }
    rest -= 1;
    for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
        const inner: borrow<TypedRows> = rowAt(rows.arrows, i).rows;
        const count = bodyCount(inner);
        if (rest < count) {
            return bodyAt(inner, rest);
        }
        rest -= count;
    }
    throw new Error("Missing body of a request");
}

// A request in the body of a function or of one of its arrows.
export class RequestPlace implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly row: ExpressionId;

    constructor(body: uint32, row: ExpressionId) {
        this.body = body;
        this.row = row;
    }
}

// Where the request at this node is. The function is the first body.
export function placeOf(rows: TypedRows, node: NodeId): RequestPlace {
    const count = bodyCount(rows);
    for (let body: uint32 = 0; body < count; body += 1) {
        const inner: borrow<TypedRows> = bodyAt(rows, body);
        for (let i: uint32 = 0; inner.hasRequests && i < inner.expressions.count(); i += 1) {
            const row = inner.expressions.at(inner.expressionAt(i));
            if (row.node.same(node) && is<Required>(row.meaning)) {
                return new RequestPlace(body, inner.expressionAt(i));
            }
        }
    }
    throw new Error("Missing request of a function");
}

// What the operand gives. A `code` gives a function, and its operand the record with the text.
function resultOf(rows: TypedRows, id: ExpressionId): TypeId {
    const row = rows.expressions.at(id);
    const form = row.meaning;
    return is<Required>(form) ? rows.expressions.at(form.operand).type : row.type;
}

// The type of the function that a `code` gives.
export function formOf(rows: TypedRows, node: NodeId): TypeId {
    const place = placeOf(rows, node);
    return bodyAt(rows, place.body).expressions.at(place.row).type;
}

// The distance of the body of this arrow from the one that has it.
function arrowPosition(rows: TypedRows, arrow: uint32): uint32 {
    let position: uint32 = 1;
    for (let i: uint32 = 0; i < arrow; i += 1) {
        position += bodyCount(rowAt(rows.arrows, i).rows);
    }
    return position;
}

// A request that a body asks for with its own types: a constant, a question, or a function that is not generic.
export class Origin implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    // Which body of the function wrote it. The function is the first.
    readonly body: uint32;
    readonly row: ExpressionId;

    constructor(owner: DeclarationId, body: uint32, row: ExpressionId) {
        this.owner = owner;
        this.body = body;
        this.row = row;
    }

    lower(
        headers: mut<Headers>,
        demand: mut<Demand>,
        outer: TypedRows,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | null {
        const rows: borrow<TypedRows> = bodyAt(outer, this.body);
        const form = rows.expressions.at(this.row).meaning;
        if (!is<Required>(form)) {
            throw new Error("Missing required operand");
        }
        const range = new Range(rows, form.first, this.row.position);
        if (!range.eligible(demand.bindings.syntax(), rows, this.row, reports)) {
            return null;
        }
        const first = demand.layouts.count();
        if (!demand.references(headers, rows, range, reports)) {
            return null;
        }
        if (!demand.expand(headers, this.owner, first, reports)) {
            return null;
        }
        let arrows = new Arrows(demand.arrows.count());
        gather(rows, range, arrows);
        const fragment = new Fragment(rows, range, form.operand);
        const targets = new ResolvedTargets(headers, demand);
        const code = operand(output.stamps, fragment, new LoweringInputs(arrows, targets), output.constants, reports);
        demand.arrows.append(arrows);
        return code === null ? null : output.stored(headers, demand, this.owner, move(code), reports);
    }
}

// A request of a body, with its private root.
export class Operand implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly root: InstanceId;
    readonly origin: Origin;

    constructor(site: NodeId, root: InstanceId, origin: Origin) {
        this.site = site;
        this.root = root;
        this.origin = origin;
    }
}

// A request of an application. The template of the function has the operand at this node.
export class AppliedOperand implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly root: InstanceId;
    readonly application: Applied;

    readonly term: TypeId | null;

    constructor(site: NodeId, root: InstanceId, application: Applied, term: TypeId | null) {
        this.term = term;
        this.site = site;
        this.root = root;
        this.application = application;
    }
}

// The requests of the applications of generic functions, numbered after those of the bodies.
export class AppliedRequests {
    private operands: List<AppliedOperand>;
    private readonly first: uint32;

    constructor(first: uint32) {
        this.first = first;
        this.operands = createList<AppliedOperand>();
    }

    end(): uint32 {
        return this.first + rowCount(this.operands);
    }
    at(position: uint32): AppliedOperand {
        return rowAt(this.operands, position - this.first);
    }

    add(
        this: mut<AppliedRequests>,
        group: mut<Demand>,
        owner: Applied,
        node: NodeId,
        type: TypeId,
        term: TypeId | null,
    ): void {
        const key = answerKey(group.bindings, node, owner.key);
        if (group.answers.has(node, key)) {
            return;
        }
        const root = group.reserveFragment(owner.key, type, owner.site);
        group.answers.reserve(node, this.end(), root, key);
        appendRow(this.operands, new AppliedOperand(node, root, owner, term));
    }
}

// The requests that give a text of `code`, in the order of the round.
export class Texts {
    private positions: List<uint32>;
    private numbers: PairIndex;

    constructor() {
        this.positions = createList<uint32>();
        this.numbers = new PairIndex();
    }

    // The request at this place, in this application, gives the next text. The requests that it needs can stand before and behind it.
    mark(this: mut<Texts>, group: Demand, place: NodeId, key: InstanceKey | null, text: boolean): void {
        const answer = group.answers.at(place, key);
        if (!is<Id<ModuleConstantKey>>(answer)) {
            throw new Error("A text has its value already");
        }
        const position = answer.position;
        if (text) {
            this.numbers.insert(position, 0, rowCount(this.positions));
        }
        appendRow(this.positions, position);
    }

    count(): uint32 {
        return rowCount(this.positions);
    }
    at(number: uint32): uint32 {
        return rowAt(this.positions, number);
    }
    has(position: uint32): boolean {
        return this.numbers.lookup(position, 0) !== null;
    }
}

// Checking can visit a later expression before an earlier arrow. Number the selected
// operands by their written subtrees. Nested operands finish before their parent.
export class WrittenRequest implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly end: uint32;
    readonly body: uint32;
    readonly row: ExpressionId;
    readonly type: TypeId;

    constructor(syntax: Syntax, rows: TypedRows, body: uint32, id: ExpressionId) {
        this.node = rows.expressions.at(id).node;
        this.end = syntax.subtreeEnd(this.node);
        this.body = body;
        this.row = id;
        this.type = resultOf(rows, id);
    }
}

export function requestOrder(selected: List<WrittenRequest>): OrderedPositions {
    return new OrderedPositions(rowCount(selected), (left, right) => {
        const a = rowAt(selected, left);
        const b = rowAt(selected, right);
        if (a.end !== b.end) {
            return a.end < b.end ? -1 : 1;
        }
        return a.node.same(b.node) ? 0 : a.node.position > b.node.position ? -1 : 1;
    });
}

class Generated implements ImplicitlyCopyable {}
class Ordinary implements ImplicitlyCopyable {}
class Literals implements ImplicitlyCopyable {}
type RequestPass = Generated | Ordinary | Literals;

// The numbers of the requests that the bodies of one group have. A request that needs another one waits for it, so their order decides only which
// finding comes first.
export class Requests {
    private operands: List<Operand>;
    private callers: PairIndex;
    private readonly first: uint32;

    constructor(first: uint32) {
        this.first = first;
        this.operands = createList<Operand>();
        this.callers = new PairIndex();
    }

    end(): uint32 {
        return this.first + rowCount(this.operands);
    }
    at(position: uint32): Operand {
        return rowAt(this.operands, position - this.first);
    }

    // A prohibited argument can stop its call before the machine enters the callee.
    private inputs(this: mut<Requests>, rows: TypedRows, site: NodeId, first: uint32, count: uint32): void {
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = rows.expressions.at(rows.argument(first, i));
            if (!argument.node.same(site)) {
                this.callers.insert(argument.node.position, 0, site.position);
            }
        }
    }

    caller(site: NodeId): NodeId | null {
        const position = this.callers.lookup(site.position, 0);
        return position === null ? null : new Id<Node>(position);
    }

    private reserve(
        this: mut<Requests>,
        headers: Headers,
        group: mut<Demand>,
        owner: DeclarationId,
        selected: List<WrittenRequest>,
    ): void {
        if (rowCount(selected) === 0) {
            return;
        }
        const order = requestOrder(selected);
        for (let i: uint32 = 0; i < rowCount(selected); i += 1) {
            const input = rowAt(selected, order.at(i));
            if (headers.learned(input.node) !== null || group.answers.has(input.node, null)) {
                continue;
            }
            const root = group.fragment(owner, input.type);
            group.answers.reserve(input.node, this.end(), root, null);
            appendRow(this.operands, new Operand(input.node, root, new Origin(owner, input.body, input.row)));
        }
    }

    // A generated text includes only its own operand and the arrows created inside it.
    computed(
        this: mut<Requests>,
        headers: Headers,
        group: mut<Demand>,
        owner: DeclarationId,
        outer: TypedRows,
        place: RequestPlace,
    ): void {
        const syntax = group.bindings.syntax();
        const rows: borrow<TypedRows> = bodyAt(outer, place.body);
        const needed = operandRows(rows, place.row);
        let selected = createList<WrittenRequest>();
        for (let i: uint32 = 0; i < needed.count(); i += 1) {
            if (needed.at(i) === 0) {
                continue;
            }
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            const operation = row.meaning;
            this.called(rows, row);
            if (is<ArrowValue>(operation)) {
                const first = place.body + arrowPosition(rows, operation.body);
                this.gather(syntax, rowAt(rows.arrows, operation.body).rows, first, new Ordinary(), selected);
            }
            if (is<Required>(operation) && (!operation.made || i === place.row.position)) {
                appendRow(selected, new WrittenRequest(syntax, rows, place.body, id));
            }
        }
        this.reserve(headers, group, owner, selected);
    }

    // The proof also reserves the texts of generated functions.
    made(this: mut<Requests>, headers: Headers, group: mut<Demand>, owner: DeclarationId, outer: TypedRows): void {
        let selected = createList<WrittenRequest>();
        this.gather(group.bindings.syntax(), outer, 0, new Generated(), selected);
        this.reserve(headers, group, owner, selected);
    }

    collect(
        this: mut<Requests>,
        headers: Headers,
        group: mut<Demand>,
        owner: DeclarationId,
        rows: TypedRows,
        literals: boolean,
    ): void {
        let selected = createList<WrittenRequest>();
        this.gather(group.bindings.syntax(), rows, 0, literals ? new Literals() : new Ordinary(), selected);
        this.reserve(headers, group, owner, selected);
    }

    private gather(
        this: mut<Requests>,
        syntax: Syntax,
        rows: TypedRows,
        body: uint32,
        pass: RequestPass,
        selected: mut<List<WrittenRequest>>,
    ): uint32 {
        const made = is<Generated>(pass);
        const literals = is<Literals>(pass);
        for (let i: uint32 = 0; rows.hasRequests && i < rows.expressions.count(); i += 1) {
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            const operation = row.meaning;
            if (!made) {
                this.called(rows, row);
            }
            if (
                is<Required>(operation) &&
                operation.made === made &&
                (!literals || is<SlashLiteral>(syntax.production(row.node)))
            ) {
                appendRow(selected, new WrittenRequest(syntax, rows, body, id));
            }
        }
        let next = body + 1;
        for (let i: uint32 = 0; i < rowCount(rows.arrows); i += 1) {
            next = this.gather(syntax, rowAt(rows.arrows, i).rows, next, pass, selected);
        }
        return next;
    }

    private called(this: mut<Requests>, rows: TypedRows, row: TypedExpression): void {
        const operation = row.meaning;
        if (is<DirectCall>(operation)) {
            this.inputs(rows, row.node, operation.first, operation.count);
        }
        if (is<ValueCall>(operation)) {
            this.inputs(rows, row.node, operation.first, operation.count);
        }
    }
}
