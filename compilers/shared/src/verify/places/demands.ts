import { Observations } from "../../flow/facts.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type BodyId, type ClosureId, ClosureKey, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { ComparisonAnswers } from "../state/evidence.js";
import type { Misuse } from "./journal.js";

const closures: uint32 = 0x8000_0000;

// The body of an instance or of a closure.
export class Owner implements ImplicitlyCopyable {
    readonly number: uint32;

    constructor(number: uint32) {
        this.number = number;
    }
}

export function instanceOwner(id: InstanceId): Owner {
    return new Owner(id.position);
}
export function closureOwner(id: ClosureId): Owner {
    return new Owner(closures + id.position);
}
export function ownerOf(id: BodyId): Owner {
    return is<Id<InstanceKey>>(id) ? instanceOwner(id) : closureOwner(id);
}

export function bodyOf(owner: Owner): BodyId {
    return owner.number < closures ? new Id<InstanceKey>(owner.number) : new Id<ClosureKey>(owner.number - closures);
}

// The inputs of a body and its captures.
export function captureNumber(position: uint32): uint32 {
    return closures + position;
}

// Something that a body does with a part of one input.
export class Demand implements ImplicitlyCopyable {
    constructor() {}
}

export type DemandId = Id<Demand>;

// The body replaces the whole of what the loan refers to, of anything behind that, or of what the loan at a loan position
// refers to.
export const partLoan: uint32 = 0;
export const partBehind: uint32 = 1;
export const partFirst: uint32 = 2;
// The body keeps loans that are inside of the input.
export const partKept: uint32 = 0xffff_ffff;

// The obligation belongs to the caller, even when an answer comes from a different body.
class Refusal implements ImplicitlyCopyable {
    readonly finding: Misuse;
    readonly request: Span | null;

    constructor(finding: Misuse, request: Span | null) {
        this.finding = finding;
        this.request = request;
    }
}

// What follows if a body does it.
class Consequences {
    callers: IdList<Demand>;
    findings: List<Refusal>;

    constructor() {
        this.callers = new IdList<Demand>();
        this.findings = createList<Refusal>();
    }
}

// What bodies do with their inputs by themselves or through calls. Bodies add to it in any order.
export class Demands {
    private inputs: PairIndex;
    private nodes: PairIndex;
    private rows: List<Consequences>;
    private known: PairIndex;
    // One if the body does it.
    private done: Uint32Vector;
    private pending: IdList<Demand>;
    // Findings that do not depend on another body.
    private direct: List<Refusal>;

    constructor() {
        this.inputs = new PairIndex();
        this.nodes = new PairIndex();
        this.rows = createList<Consequences>();
        this.known = new PairIndex();
        this.done = new Uint32Vector(0xffff_ffff);
        this.pending = new IdList<Demand>();
        this.direct = createList<Refusal>();
    }

    node(this: mut<Demands>, owner: Owner, input: uint32, part: uint32): DemandId {
        const count = this.inputs.count();
        const row = this.inputs.insert(owner.number, input, count) ?? count;
        const next = this.nodes.count();
        const known = this.nodes.insert(row, part, next);
        if (known !== null) {
            return new Id<Demand>(known);
        }
        appendRow(this.rows, new Consequences());
        this.done.append(0);
        return new Id<Demand>(next);
    }

    mark(this: mut<Demands>, node: DemandId): void {
        if (this.done.at(node.position) !== 0) {
            return;
        }
        this.done.replace(node.position, 1);
        this.pending.append(node);
    }

    // If a body does the first one, its caller does the second one.
    pass(this: mut<Demands>, callee: DemandId, caller: DemandId): void {
        if (this.known.insert(callee.position, caller.position, 0) !== null) {
            return;
        }
        if (this.done.at(callee.position) !== 0) {
            this.mark(caller);
        }
        let row: mut<Consequences> = editRow(this.rows, callee.position);
        row.callers.append(caller);
    }

    // The same with a finding. Null if it does not depend on another body.
    refuse(this: mut<Demands>, callee: DemandId | null, finding: Misuse, request: Span | null): void {
        const refusal = new Refusal(finding, request);
        if (callee === null) {
            appendRow(this.direct, refusal);
            return;
        }
        let row: mut<Consequences> = editRow(this.rows, callee.position);
        appendRow(row.findings, refusal);
    }

    // After the last body. False if there is a finding or if the work is refused.
    solve(this: mut<Demands>, reports: mut<Reports>): boolean {
        const before = reports.findingCount();
        if (!report(this.direct, reports)) {
            return false;
        }
        while (this.pending.count() !== 0) {
            const node = this.pending.pop();
            const count = rowAt(this.rows, node.position).callers.count();
            if (!report(rowAt(this.rows, node.position).findings, reports)) {
                return false;
            }
            for (let position: uint32 = 0; position < count; position += 1) {
                const caller = rowAt(this.rows, node.position).callers.at(position);
                this.mark(caller);
            }
        }
        return reports.findingCount() === before;
    }
}

function report(findings: List<Refusal>, reports: mut<Reports>): boolean {
    for (let position: uint32 = 0; position < rowCount(findings); position += 1) {
        const refusal = rowAt(findings, position);
        const row = refusal.finding;
        const before = reports.findingCount();
        if (!reports.report(Finding.hinted(row.code, row.site, row.related, row.advice))) {
            return false;
        }
        if (refusal.request === null) {
            continue;
        }
        let sites = createList<Span>();
        appendRow(sites, refusal.request);
        if (!reports.attachRequests(before, move(sites))) {
            return false;
        }
    }
    return true;
}

// An ordered comparison asks which two observations can coexist at a particular
// point, including its local frame. The two subjects need not be distinct.
export class ComparisonPurpose implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: ComparisonPurpose): boolean {
        return this.label === other.label;
    }
}

export const compareAccess = new ComparisonPurpose("access");
export const compareParent = new ComparisonPurpose("parent");
export const compareTransfer = new ComparisonPurpose("transfer");
export const compareRetained = new ComparisonPurpose("retained");

// Column of a point in the comparison index.
function column(purpose: ComparisonPurpose): uint32 {
    if (purpose.same(compareAccess)) {
        return 0;
    }
    if (purpose.same(compareParent)) {
        return 1;
    }
    if (purpose.same(compareTransfer)) {
        return 2;
    }
    if (purpose.same(compareRetained)) {
        return 3;
    }
    throw new Error("Unknown comparison purpose");
}

export class Request implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly left: uint32;
    readonly right: uint32;
    readonly kind: ComparisonPurpose;

    constructor(point: uint32, left: uint32, right: uint32, kind: ComparisonPurpose) {
        this.point = point;
        this.left = left;
        this.right = right;
        this.kind = kind;
    }
}

export type RequestId = Id<Request>;

// A projection carries a side unchanged, or fixes it on this edge.
// A call into a finalizer has a separate edge for each matching caller.
class Projection implements ImplicitlyCopyable {
    readonly target: RequestId;
    readonly left: uint32 | null;
    readonly right: uint32 | null;

    constructor(target: RequestId, left: uint32 | null, right: uint32 | null) {
        this.target = target;
        this.left = left;
        this.right = right;
    }
}

class Incoming {
    readonly edge: uint32;
    proof: uint32 | null;
    seeded: boolean;
    seeds: PairIndex;
    premises: IdList<Request>;
    mappings: List<Projection>;

    constructor(edge: uint32) {
        this.edge = edge;
        this.proof = null;
        this.seeded = false;
        this.seeds = new PairIndex();
        this.premises = new IdList<Request>();
        this.mappings = createList<Projection>();
    }

    answered(): boolean {
        if (this.seeded && this.seeds.count() === 0) {
            return false;
        }
        return this.proof !== null || this.seeded || this.premises.count() !== 0;
    }
}

class Question {
    readonly request: Request;
    positions: PairIndex;
    incoming: List<Incoming>;
    seeding: uint32 | null;

    constructor(request: Request) {
        this.request = request;
        this.positions = new PairIndex();
        this.incoming = createList<Incoming>();
        this.seeding = null;
    }

    expect(this: mut<Question>, edge: uint32): uint32 {
        const next = rowCount(this.incoming);
        const seen = this.positions.insert(edge, 0, next);
        if (seen !== null) {
            return seen;
        }
        appendRow(this.incoming, new Incoming(edge));
        return next;
    }

    // Keep the predecessor set. An old answer is no longer evidence.
    reopen(this: mut<Question>): void {
        this.seeding = null;
        while (rowCount(this.incoming) !== 0) {
            popRow(this.incoming);
        }
        for (let i: uint32 = 0; i < this.positions.count(); i += 1) {
            appendRow(this.incoming, new Incoming(this.positions.leftAt(i)));
        }
    }
}

class Callers {
    uses: List<Projection>;
    // Each pair is sent to each dependent only once, even round a loop.
    sent: uint32;
    scheduled: boolean;

    constructor() {
        this.uses = createList<Projection>();
        this.sent = 0;
        this.scheduled = false;
    }
}

class Propagation {
    callers: List<Callers>;
    pending: IdList<Request>;

    constructor(count: uint32) {
        this.callers = createList<Callers>();
        this.pending = new IdList<Request>();
        for (let i: uint32 = 0; i < count; i += 1) {
            appendRow(this.callers, new Callers());
        }
    }

    schedule(this: mut<Propagation>, id: RequestId): void {
        let row = editRow(this.callers, id.position);
        if (row.scheduled) {
            return;
        }
        row.scheduled = true;
        this.pending.append(id);
    }

    prepare(this: mut<Propagation>, id: RequestId, question: Question, answers: mut<Observations>): boolean {
        if (rowCount(question.incoming) === 0) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(question.incoming); i += 1) {
            const edge = rowAt(question.incoming, i);
            if (!edge.answered()) {
                return false;
            }
            if (edge.seeded || edge.proof !== null) {
                answers.enter(id.position);
                this.schedule(id);
            }
            for (let j: uint32 = 0; j < edge.seeds.count(); j += 1) {
                answers.together(id.position, edge.seeds.leftAt(j), edge.seeds.rightAt(j));
            }
            for (let j: uint32 = 0; j < edge.premises.count(); j += 1) {
                let callers = editRow(this.callers, edge.premises.at(j).position);
                appendRow(callers.uses, rowAt(edge.mappings, j));
            }
        }
        return true;
    }

    private send(
        this: mut<Propagation>,
        answers: mut<Observations>,
        index: uint32,
        through: Projection,
        first: uint32,
        end: uint32,
    ): void {
        const target = through.target.position;
        let changed = answers.enter(target);
        for (let i = first; i < end; i += 1) {
            const left = through.left ?? answers.leftAt(index, i);
            const right = through.right ?? answers.rightAt(index, i);
            if (answers.together(target, left, right)) {
                changed = true;
            }
        }
        if (changed) {
            this.schedule(through.target);
        }
    }

    run(this: mut<Propagation>, answers: mut<Observations>): boolean {
        while (this.pending.count() !== 0) {
            const index = this.pending.pop().position;
            const first = rowAt(this.callers, index).sent;
            const count = rowCount(rowAt(this.callers, index).uses);
            const end = answers.pairCount(index);
            editRow(this.callers, index).scheduled = false;
            for (let i: uint32 = 0; i < count; i += 1) {
                const use: Projection = rowAt(rowAt(this.callers, index).uses, i);
                this.send(answers, index, use, first, end);
            }
            editRow(this.callers, index).sent = end;
        }
        // A cycle without an input or an exclusion cannot support an empty answer.
        for (let i: uint32 = 0; i < rowCount(this.callers); i += 1) {
            if (!answers.reached(i)) {
                return false;
            }
        }
        return true;
    }
}

// Each registration names an input of the requested comparison. Register both
// operands before settling any callers. There is no multiplication of may sets.
export class Comparisons implements ComparisonAnswers {
    private positions: PairIndex;
    private subjects: PairIndex;
    private keys: PairIndex;
    private rows: List<Question>;
    private answers: Observations;
    private settled: boolean;
    // Ordered operand pairs, also indexed by the parent of the other operand.
    private loans: PairIndex;
    private parents: PairIndex;

    constructor() {
        this.loans = new PairIndex();
        this.parents = new PairIndex();
        this.positions = new PairIndex();
        this.subjects = new PairIndex();
        this.keys = new PairIndex();
        this.rows = createList<Question>();
        this.answers = new Observations();
        this.settled = true;
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(index: uint32): Request {
        return rowAt(this.rows, index).request;
    }

    ask(this: mut<Comparisons>, point: uint32, left: uint32, right: uint32, kind: ComparisonPurpose): RequestId {
        const site = this.positions.count();
        const p = this.positions.insert(point, column(kind), site) ?? site;
        const pair = this.subjects.count();
        const q = this.subjects.insert(left, right, pair) ?? pair;
        const next = this.count();
        const known = this.keys.insert(p, q, next);
        if (known !== null) {
            return new Id<Request>(known);
        }
        appendRow(this.rows, new Question(new Request(point, left, right, kind)));
        this.settled = false;
        return new Id<Request>(next);
    }

    request(point: uint32, left: uint32, right: uint32, kind: ComparisonPurpose): RequestId {
        const site = this.positions.lookup(point, column(kind));
        const pair = this.subjects.lookup(left, right);
        const id = site === null || pair === null ? null : this.keys.lookup(site, pair);
        if (id === null) {
            throw new Error("Missing comparison");
        }
        if (!this.settled) {
            throw new Error("Unsettled comparison");
        }
        return new Id<Request>(id);
    }

    reserve(this: mut<Comparisons>, a: uint32, b: uint32, left: uint32, right: uint32): void {
        this.loans.insert(a, b, 0);
        this.parents.insert(a, right, left);
        this.parents.insert(b, left, right);
    }

    simultaneous(a: uint32, b: uint32): boolean {
        return this.loans.lookup(a, b) !== null || this.loans.lookup(b, a) !== null;
    }

    source(by: uint32, other: uint32): uint32 | null {
        return this.parents.lookup(by, other);
    }

    expect(this: mut<Comparisons>, id: RequestId, edge: uint32): void {
        let row = editRow(this.rows, id.position);
        if (row.positions.lookup(edge, 0) !== null) {
            return;
        }
        row.expect(edge);
        this.settled = false;
    }

    seed(this: mut<Comparisons>, id: RequestId, edge: uint32): void {
        this.settled = false;
        let row = editRow(this.rows, id.position);
        const index = row.expect(edge);
        let incoming = editRow(row.incoming, index);
        if (incoming.proof !== null) {
            throw new Error("Excluded comparison has a seed");
        }
        incoming.seeded = true;
        row.seeding = index;
    }

    offer(this: mut<Comparisons>, id: RequestId, left: uint32, right: uint32): void {
        let row = editRow(this.rows, id.position);
        const active = row.seeding;
        if (active === null) {
            throw new Error("Missing edge of comparison seed");
        }
        let incoming = editRow(row.incoming, active);
        if (incoming.seeds.insert(left, right, 0) === null) {
            this.settled = false;
        }
    }

    exclude(this: mut<Comparisons>, id: RequestId, edge: uint32, proof: uint32): void {
        this.settled = false;
        let row = editRow(this.rows, id.position);
        const index = row.expect(edge);
        let incoming = editRow(row.incoming, index);
        if (incoming.seeded || incoming.premises.count() !== 0) {
            throw new Error("Excluded comparison has a predecessor");
        }
        if (incoming.proof !== null && incoming.proof !== proof) {
            throw new Error("Inconsistent comparison proofs");
        }
        incoming.proof = proof;
    }

    require(this: mut<Comparisons>, id: RequestId, edge: uint32, premise: RequestId): void {
        this.rename(id, edge, premise, null, null);
    }

    rename(
        this: mut<Comparisons>,
        id: RequestId,
        edge: uint32,
        premise: RequestId,
        left: uint32 | null,
        right: uint32 | null,
    ): void {
        this.settled = false;
        let row = editRow(this.rows, id.position);
        const index = row.expect(edge);
        let incoming = editRow(row.incoming, index);
        if (incoming.proof !== null) {
            throw new Error("Excluded comparison has a premise");
        }
        incoming.premises.append(premise);
        appendRow(incoming.mappings, new Projection(id, left, right));
    }

    reopen(this: mut<Comparisons>, id: RequestId): void {
        this.settled = false;
        editRow(this.rows, id.position).reopen();
    }

    solve(this: mut<Comparisons>): boolean {
        if (this.settled) {
            return true;
        }
        let propagation = new Propagation(this.count());
        let answers = new Observations();
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            if (!propagation.prepare(new Id<Request>(i), rowAt(this.rows, i), answers)) {
                return false;
            }
        }
        if (!propagation.run(answers)) {
            return false;
        }
        this.answers = move(answers);
        this.settled = true;
        return true;
    }

    complete(): boolean {
        return this.settled;
    }

    pointAt(index: uint32): uint32 {
        return this.at(index).point;
    }
    settledAt(index: uint32): boolean {
        return this.settled && this.answers.reached(index);
    }

    accounts(index: uint32, edge: uint32): boolean {
        if (!this.settledAt(index)) {
            return false;
        }
        const row = rowAt(this.rows, index);
        return row.positions.lookup(edge, 0) !== null;
    }

    exclusion(id: RequestId, edge: uint32): uint32 | null {
        const row = rowAt(this.rows, id.position);
        const pos = row.positions.lookup(edge, 0);
        if (!this.settled || pos === null) {
            throw new Error("Missing comparison predecessor");
        }
        return rowAt(row.incoming, pos).proof;
    }

    paired(id: RequestId, left: uint32, right: uint32): boolean {
        if (!this.settled || !this.answers.reached(id.position)) {
            throw new Error("Unsettled comparison");
        }
        return this.answers.paired(id.position, left, right);
    }
}
