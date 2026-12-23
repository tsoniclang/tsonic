import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { type Edge, wayCompleted } from "../core/edge.js";
import type { OperationId } from "../core/operation.js";
import type { SlotId, Slot } from "../core/slot.js";
import { Pin, Write } from "../core/transfer.js";
import { suspends } from "../core/walk.js";
import { issueACCESS03, issueLOAN02, issueSUSPEND03 } from "../diagnostics/codes.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import type { Region, RegionId } from "../flow/regions.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { Ledger } from "./access.js";
import { Journal, Misuse } from "./journal.js";
import { everything, type Recording } from "./recording.js";
import type { Lending } from "./supports.js";
import { Endings, Search, Window } from "./uses.js";

export function spanOf(ledger: Ledger, operation: OperationId): Span {
    return ledger.evidence.place(ledger.body.rows.operations.at(operation).origin);
}

// The operation that needs a broken loan. An assignment is one as a whole, also when its destination is held. After a suspension the place counts.
function usedAt(ledger: Ledger, operation: OperationId, code: DiagnosticCode): Span {
    const row = ledger.body.rows.operations.at(operation);
    return is<Write | Pin>(row.operation) && code.name === issueLOAN02.name ? ledger.evidence.span(row.origin) : ledger.evidence.place(row.origin);
}

function named(ledger: Ledger, slot: SlotId): boolean { return ledger.body.rows.slots.at(slot).name !== null; }

// Where the slot got its value.
export function filledAt(ledger: Ledger, slot: SlotId, otherwise: Span): Span {
    const filler = ledger.scopes.filler(slot);
    return filler === null ? otherwise : ledger.evidence.filled(ledger.body.rows.operations.at(filler).origin);
}

// The whole declaration of a slot. A temporary has only the operation that filled it.
export function declared(ledger: Ledger, slot: SlotId, otherwise: Span): Span {
    const name = ledger.body.rows.slots.at(slot).name;
    return name === null ? filledAt(ledger, slot, otherwise) : ledger.evidence.declaration(name.origin);
}

// A suspension that has broken a loan has a code of its own.
function codeOf(ledger: Ledger, by: OperationId, code: DiagnosticCode): DiagnosticCode {
    return suspends(ledger.body.rows.operations.at(by).operation) ? issueSUSPEND03 : code;
}

// The code for a loan that is used later. The first operation that has broken it counts.
function lateCode(ledger: mut<Ledger>, held: Lending, cause: RegionId): DiagnosticCode {
    const support = ledger.supportOf(held, cause);
    const breaks = ledger.supports.at(support).breaks;
    if (ledger.supports.operations.count(breaks) === 0) return issueLOAN02;
    return codeOf(ledger, ledger.supports.operations.at(breaks, 0), issueLOAN02);
}

// What the rule for loans has found.
export class Blame {
    journal: Journal;
    endings: Endings;
    recording: Recording;
    private search: Search;
    // The owners whose release already has a finding, and the length of the journal before it.
    private owners: IdList<Slot>;
    private marks: Uint32Vector;

    constructor() {
        this.journal = new Journal();
        this.endings = new Endings();
        this.recording = everything;
        this.search = new Search();
        this.owners = new IdList<Slot>();
        this.marks = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Blame>, entry: Misuse): void { if (this.recording.findings) this.journal.add(entry); }

    rewind(this: mut<Blame>, mark: uint32): void {
        this.journal.rewind(mark);
        while (this.marks.count() !== 0 && this.marks.at(this.marks.count() - 1) >= mark) {
            this.marks.pop();
            this.owners.pop();
        }
    }

    // False if the loan in the cell cannot be used. Then there is a finding.
    use(this: mut<Blame>, ledger: mut<Ledger>, held: mut<Lending>, cell: RegionId, operation: OperationId): boolean {
        const slot = ledger.rootOf(cell);
        const since = named(ledger, slot) ? null : ledger.scopes.filler(slot);
        const cause = this.search.cause(ledger, held, this.endings, cell, new Window(since, operation));
        if (cause === null) return true;
        const root = ledger.rootOf(cause);
        const place = spanOf(ledger, operation);
        if (named(ledger, root)) {
            const code = lateCode(ledger, held, cause);
            const site = since === null ? usedAt(ledger, operation, code) : filledAt(ledger, slot, place);
            this.add(new Misuse(code, site, declared(ledger, root, site)));
            return false;
        }
        const related = filledAt(ledger, slot, place);
        this.overlapping(ledger, held, cell, cause, related);
        const support = ledger.supportOf(held, cause);
        const whole = ledger.supports.whole(support);
        ledger.store(held, cause, whole);
        return false;
    }

    // The end of a pin. If a loan on the way was broken too, the operation that uses the place reports that one.
    unpin(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, pin: SlotId, operation: OperationId): void {
        const cells = ledger.storage.ofSlot(pin);
        const cell = cells.at(0);
        const window = new Window(ledger.scopes.filler(pin), operation);
        if (!this.search.alone(ledger, held, this.endings, cell, window)) return;
        const related = spanOf(ledger, ledger.scopes.filler(pin) ?? operation);
        this.overlapping(ledger, held, cell, cell, related);
    }

    // Each operation that has broken the loan of a temporary before its use. `cause` is the loan that it broke first.
    private overlapping(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, cell: RegionId, cause: RegionId,
        related: Span): void {
        const support = ledger.supportOf(held, cause);
        const breaks = ledger.supports.at(support).breaks;
        for (let position: uint32 = 0; position < ledger.supports.operations.count(breaks); position += 1) {
            const by = ledger.supports.operations.at(breaks, position);
            const maker = ledger.makers.maker(cause, by) ?? ledger.makers.maker(cell, by);
            const source = maker === null ? related : ledger.evidence.filled(ledger.body.rows.operations.at(maker).origin);
            this.add(new Misuse(codeOf(ledger, by, issueACCESS03), spanOf(ledger, by), source));
        }
    }

    // False if one of the loans in the cells cannot be used.
    useAll(this: mut<Blame>, ledger: mut<Ledger>, held: mut<Lending>, cells: IdList<Region>, operation: OperationId): boolean {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cell = cells.at(position);
            // Several loan positions can have the same cell. They follow each other.
            if (position !== 0 && cells.at(position - 1).same(cell)) continue;
            if (!this.use(ledger, held, cell, operation)) return false;
        }
        return true;
    }

    // The result has waited for a finalizer. What has broken one of its loans is a finding by itself.
    waited(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, result: SlotId, returned: OperationId): void {
        const cells = ledger.storage.ofSlot(result);
        const related = spanOf(ledger, returned);
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cause = this.search.cause(ledger, held, this.endings, cells.at(position), new Window(null, returned));
            if (cause === null) continue;
            const support = ledger.supportOf(held, cause);
            const breaks = ledger.supports.at(support).breaks;
            for (let next: uint32 = 0; next < ledger.supports.operations.count(breaks); next += 1) {
                const by = ledger.supports.operations.at(breaks, next);
                this.add(new Misuse(codeOf(ledger, by, issueLOAN02), spanOf(ledger, by), related));
            }
        }
    }

    private known(slot: SlotId): boolean {
        for (let position: uint32 = 0; position < this.owners.count(); position += 1) {
            if (this.owners.at(position).same(slot)) return true;
        }
        return false;
    }

    // The hook of an owner uses its loans when control leaves by the edge.
    release(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, slot: SlotId, cells: IdList<Region>, edge: Edge): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cause = this.search.cause(ledger, held, this.endings, cells.at(position), new Window(null, edge.operation));
            if (cause === null || !this.recording.findings || this.known(slot)) continue;
            this.owners.append(slot);
            this.marks.append(this.journal.count());
            const site = leaving(ledger, slot, edge);
            const root = ledger.rootOf(cause);
            const support = ledger.supportOf(held, cause);
            const lost = this.endings.needed(ledger, support);
            const code = lateCode(ledger, held, cause);
            if (named(ledger, root) || lost) this.add(new Misuse(code, site, declared(ledger, root, site)));
            else {
                const related = filledAt(ledger, slot, site);
                this.overlapping(ledger, held, cells.at(position), cause, related);
            }
        }
    }
}

// The closing brace at the normal end of a scope, otherwise the operation that leaves it.
function leaving(ledger: Ledger, slot: SlotId, edge: Edge): Span {
    if (!edge.way.same(wayCompleted)) return spanOf(ledger, edge.operation);
    const scope = ledger.body.rows.slots.at(slot).scope;
    return ledger.evidence.span(ledger.scopes.closing(ledger.body, scope));
}
