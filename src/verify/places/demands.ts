import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type BodyId, type ClosureId, ClosureKey, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Misuse } from "./journal.js";

const closures: uint32 = 0x8000_0000;

// The body of an instance or of a closure.
export class Owner implements ImplicitlyCopyable {
    readonly number: uint32;

    constructor(number: uint32) { this.number = number; }
}

export function instanceOwner(id: InstanceId): Owner { return new Owner(id.position); }
export function closureOwner(id: ClosureId): Owner { return new Owner(closures + id.position); }
export function ownerOf(id: BodyId): Owner { return is<Id<InstanceKey>>(id) ? instanceOwner(id) : closureOwner(id); }

export function bodyOf(owner: Owner): BodyId {
    return owner.number < closures ? new Id<InstanceKey>(owner.number) : new Id<ClosureKey>(owner.number - closures);
}

// The inputs of a body and its captures.
export function captureNumber(position: uint32): uint32 { return closures + position; }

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
        if (known !== null) return new Id<Demand>(known);
        appendRow(this.rows, new Consequences());
        this.done.append(0);
        return new Id<Demand>(next);
    }

    mark(this: mut<Demands>, node: DemandId): void {
        if (this.done.at(node.position) !== 0) return;
        this.done.replace(node.position, 1);
        this.pending.append(node);
    }

    // If a body does the first one, its caller does the second one.
    pass(this: mut<Demands>, callee: DemandId, caller: DemandId): void {
        if (this.known.insert(callee.position, caller.position, 0) !== null) return;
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
        if (!report(this.direct, reports)) return false;
        while (this.pending.count() !== 0) {
            const node = this.pending.pop();
            const count = rowAt(this.rows, node.position).callers.count();
            if (!report(rowAt(this.rows, node.position).findings, reports)) return false;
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
        if (!reports.report(Finding.hinted(row.code, row.site, row.related, row.advice))) return false;
        if (refusal.request === null) continue;
        let sites = createList<Span>();
        appendRow(sites, refusal.request);
        if (!reports.attachRequests(before, move(sites))) return false;
    }
    return true;
}
