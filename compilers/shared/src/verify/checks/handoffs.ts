import { Id } from "../../base/identity/id.js";
import { Call } from "../../core/operations/call.js";
import { Write } from "../../core/operations/transfer.js";
import type { OperationId } from "../../core/operations/operation.js";
import { CaptureSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { issueACCESS03, issueLOAN02 } from "../../diagnostics/codes.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount, type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { calleeOf, inputOf } from "../effects/course.js";
import { declared, filledAt, spanOf } from "../obligations/blame.js";
import { returnOf } from "../state/returns.js";
import type { Evidence } from "../state/evidence.js";
import type { Ledger } from "../places/access.js";
import { compareRetained, compareTransfer, type ComparisonPurpose } from "../places/demands.js";
import { Misuse } from "../places/journal.js";
import { basis } from "../places/overlap.js";
import type { Entry, Reach } from "../state/entries.js";
import { Cells } from "../state/inside.js";
import type { Lending, SupportId } from "../state/supports.js";

// A successful launch keeps its job loans even if a subsequent operation
// fails. Only the captured environment survives local cleanup until join.
export function launched(
    ledger: mut<Ledger>,
    held: mut<Lending>,
    loans: List<SupportId>,
    operation: OperationId,
): Misuse | null {
    if (rowCount(loans) === 0 || ledger.body.inputs.count !== 1) {
        return null;
    }
    const token = ledger.body.rows.pool.at(ledger.body.inputs, 0);
    const cell = ledger.storage.joined(token);
    let all = ledger.supportOf(held, cell);
    for (let i: uint32 = 0; i < rowCount(loans); i += 1) {
        const support = rowAt(loans, i);
        const count = ledger.supports.entryCount(support);
        ledger.work += count;
        for (let j: uint32 = 0; j < count; j += 1) {
            const origin = ledger.rootOf(ledger.supports.entryAt(support, j).region);
            if (is<CaptureSlot>(ledger.body.rows.slots.at(origin).role)) {
                continue;
            }
            const site = spanOf(ledger, operation);
            return Misuse.plain(issueLOAN02, site, declared(ledger, origin, site));
        }
        all = ledger.supports.union(all, support);
    }
    ledger.store(held, cell, all);
    return null;
}

// A returned grant is witnessed by the actual operand of the promised
// result position. A direct grant names its own place.
function source(ledger: Ledger, entry: Entry, position: uint32, site: Span): Span {
    const grant = entry.status.grant;
    if (grant === null) {
        return site;
    }
    const call = ledger.body.rows.operations.at(grant).operation;
    if (is<Call>(call)) {
        const callee = calleeOf(ledger.body, call);
        const count = ledger.evidence.promiseCount(call.target, callee);
        for (let i: uint32 = 0; i < count; i += 1) {
            const promise = ledger.evidence.promise(call.target, callee, i);
            if (!promise.certain || promise.result !== position) {
                continue;
            }
            const input = inputOf(ledger.body, call, promise.input);
            if (is<Id<Slot>>(input)) {
                return filledAt(ledger, input, site);
            }
        }
    }
    return spanOf(ledger, grant);
}

export function selfLoan(ledger: Ledger, operation: OperationId, entry: Entry, position: uint32): Misuse {
    const site = spanOf(ledger, operation);
    return Misuse.plain(issueLOAN02, site, source(ledger, entry, position, site));
}

// A loan stored in a field can depend on a sibling's external backing.
// Only a receiver entitled to exercise both rights needs their comparison.
function clash(ledger: Ledger, slot: SlotId, left: Entry, right: Entry, kind: ComparisonPurpose): boolean {
    if (left.status.cut !== null || right.status.cut !== null) {
        return false;
    }
    if (left.status.suspended || right.status.suspended) {
        return false;
    }
    if (!left.access.changes && !right.access.changes) {
        return false;
    }
    if (!ledger.storage.regions.overlaps(left.region, right.region)) {
        return false;
    }
    const point = ledger.point;
    if (point === null) {
        throw new Error("Carrier without a comparison point");
    }
    const request = ledger.comparisons.request(point, slot.position, slot.position, kind);
    const first = basis(ledger.body.rows, ledger.storage.regions, left);
    const second = basis(ledger.body.rows, ledger.storage.regions, right);
    return ledger.comparisons.paired(request, first, second);
}

function conflict(
    ledger: mut<Ledger>,
    slot: SlotId,
    a: SupportId,
    b: SupportId,
    kind: ComparisonPurpose,
): Entry | null {
    for (let i: uint32 = 0; i < ledger.supports.entryCount(a); i += 1) {
        const left = ledger.supports.entryAt(a, i);
        for (let j: uint32 = 0; j < ledger.supports.entryCount(b); j += 1) {
            const right = ledger.supports.entryAt(b, j);
            ledger.work += 1;
            if (!clash(ledger, slot, left, right, kind)) {
                continue;
            }
            const first = left.status.grant;
            const second = right.status.grant;
            if (first !== null && (second === null || first.position > second.position)) {
                return left;
            }
            return right;
        }
    }
    return null;
}

// Only a position ending in a value can gather several grants. A path
// ending in an actual loan field always carries just that loan.
export function combinesGrants(evidence: Evidence, slot: Slot, position: uint32): boolean {
    const type = slot.type;
    const depth = evidence.loan(type, position).depth;
    let owner = type;
    for (let i: uint32 = 0; i < depth; i += 1) {
        const field = evidence.field(owner, evidence.loanField(type, position, i));
        if (!field.content.owned()) {
            return false;
        }
        owner = field.type;
    }
    return true;
}

function inspect(ledger: mut<Ledger>, held: Lending, slot: SlotId, cells: Cells, site: Span): Misuse | null {
    for (let i: uint32 = 0; i < cells.positions; i += 1) {
        // In one position, ask only about pairs formed by an installation.
        // Several alternatives of the same grant supply no such pair.
        const first = combinesGrants(ledger.evidence, ledger.body.rows.slots.at(slot), i) ? i : i + 1;
        for (let j: uint32 = first; j < cells.positions; j += 1) {
            const kind = i === j ? compareRetained : compareTransfer;
            for (let a: uint32 = 0; a < cells.count(i); a += 1) {
                const left = ledger.supportOf(held, cells.at(i, a));
                for (let b: uint32 = 0; b < cells.count(j); b += 1) {
                    const right = ledger.supportOf(held, cells.at(j, b));
                    const found = conflict(ledger, slot, left, right, kind);
                    if (found === null) {
                        continue;
                    }
                    return Misuse.plain(issueACCESS03, site, source(ledger, found, 0, site));
                }
            }
        }
    }
    return null;
}

// A result is retained by the exit, not taken as an operation input.
// A constructor can fill the receiver one field at a time.
export function returning(ledger: mut<Ledger>, held: Lending, operation: OperationId): Misuse | null {
    const exit = returnOf(ledger.body, operation);
    if (exit === null || exit.value === null) {
        return null;
    }
    return handoff(ledger, held, exit.value, operation);
}

function transferSite(ledger: Ledger, slot: SlotId, operation: OperationId): Span {
    const site = spanOf(ledger, operation);
    const source = ledger.scopes.filler(slot);
    if (source !== null && returnOf(ledger.body, operation) !== null) {
        const op = ledger.body.rows.operations.at(source).operation;
        if (is<Write>(op) && is<Id<Slot>>(op.value)) {
            return filledAt(ledger, op.value, site);
        }
    }
    return filledAt(ledger, slot, site);
}

// A write through a common holder or an imprecise path cannot keep the
// positions of a carrier separate for the next handoff.
export function packed(ledger: Ledger, reach: Reach): boolean {
    if (!reach.content.owned() || ledger.evidence.loanCount(reach.type) < 2) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(reach.ends); i += 1) {
        const region = rowAt(reach.ends, i).region;
        if (ledger.storage.loose(region) || ledger.storage.holder(region) !== null) {
            return true;
        }
    }
    return false;
}

export function handoff(ledger: mut<Ledger>, held: Lending, slot: SlotId, operation: OperationId): Misuse | null {
    const value: Slot = ledger.body.rows.slots.at(slot);
    if (value.content.read() || ledger.evidence.loanCount(value.type) === 0) {
        return null;
    }
    const reach = ledger.behind(held, slot);
    const site = transferSite(ledger, slot, operation);
    for (let i: uint32 = 0; i < rowCount(reach.ends); i += 1) {
        const region = rowAt(reach.ends, i).region;
        const cells = new Cells(ledger.storage, region, value.type, true);
        const refusal = inspect(ledger, held, slot, cells, site);
        if (refusal !== null) {
            return refusal;
        }
    }
    return null;
}
