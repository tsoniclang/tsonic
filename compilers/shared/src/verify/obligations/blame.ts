import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Await, Start } from "../../core/operations/control.js";
import { type Edge, wayCompleted } from "../../core/bodies/edge.js";
import { type InputRun, resultOf } from "../../core/bodies/inputs.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { InputSlot, isLoop, type Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Copy } from "../../core/operations/transfer.js";
import { suspends } from "../../core/bodies/walk.js";
import { issueACCESS03, issueLOAN02, issueSUSPEND03 } from "../../diagnostics/codes.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Ledger } from "../places/access.js";
import { Journal, Misuse } from "../places/journal.js";
import { everything, type Recording } from "../state/recording.js";
import type { Lending } from "../state/supports.js";
import { Endings, Search, Window } from "../places/uses.js";

const readFirst = "Get this value in a statement before, and put it into a const.";
const ownInput = "Write owned<T> for this input. Then the function has the value itself while it waits.";
const ownSource = "Keep the backing in the frame or pass the source as owned<T>.";
const awaitFirst = "Await it in a statement before, and put the result into a const.";

export function spanOf(ledger: Ledger, operation: OperationId): Span {
    return ledger.evidence.place(ledger.body.rows.operations.at(operation).origin);
}

function named(ledger: Ledger, slot: SlotId): boolean {
    return ledger.body.rows.slots.at(slot).name !== null;
}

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
    return suspends(ledger.body.rows.operations.at(by).operation) || ledger.records.mayWait(by) ? issueSUSPEND03 : code;
}

// The code for a loan that is used later. The first operation that has broken it counts.
function lateCode(ledger: mut<Ledger>, held: Lending, cause: RegionId): DiagnosticCode {
    const support = ledger.supportOf(held, cause);
    const breaks = ledger.supports.at(support).breaks;
    if (ledger.supports.operations.count(breaks) === 0) {
        return issueLOAN02;
    }
    return codeOf(ledger, ledger.supports.operations.at(breaks, 0), issueLOAN02);
}

// What to write if an input is lent and used after the function has waited.
function ofInput(ledger: Ledger, root: SlotId, code: DiagnosticCode): string | null {
    const slot = ledger.body.rows.slots.at(root);
    return code.name === issueSUSPEND03.name && is<InputSlot>(slot.role) && !slot.content.owned() ? ownInput : null;
}

// Whether the operation reads this slot.
function reads(inputs: InputRun, value: SlotId): boolean {
    for (let position: uint32 = 0; position < inputs.count(); position += 1) {
        if (inputs.at(position).slot.same(value)) {
            return true;
        }
    }
    return false;
}

// Whether what `by` borrows is still a loan when it arrives at `user`, perhaps through others in between.
function arrives(ledger: Ledger, by: OperationId, user: OperationId): boolean {
    const rows: borrow<BodyRows> = ledger.body.rows;
    let value = resultOf(rows.operations.at(by).operation);
    for (let next = by.position + 1; next <= user.position && value !== null; next += 1) {
        const id = new Id<OperationRow>(next);
        const operation = rows.operations.at(id).operation;
        if (!reads(ledger.inputs.of(id), value)) {
            continue;
        }
        if (next === user.position) {
            return true;
        }
        const result = resultOf(operation);
        value = result !== null && !ledger.storage.bare(result) ? result : null;
    }
    return false;
}

// What to write if an operation has broken the loan of a temporary that `user` needs. A part that gives a value can come before
// the statement. If both loans go into one call, no order of the statements helps.
function earlier(ledger: Ledger, by: OperationId, user: OperationId | null): string | null {
    const operation = ledger.body.rows.operations.at(by).operation;
    if (is<Await | Start>(operation)) {
        return awaitFirst;
    }
    if (is<Copy>(operation)) {
        return readFirst;
    }
    return is<Borrow>(operation) && user !== null && !arrives(ledger, by, user) ? readFirst : null;
}

// A temporary cannot use the loan in its cell. `cause` is the loan that was broken first, and `user` the operation that needs it.
class Broken implements ImplicitlyCopyable {
    readonly cell: RegionId;
    readonly cause: RegionId;
    readonly user: OperationId | null;

    constructor(cell: RegionId, cause: RegionId, user: OperationId | null) {
        this.cell = cell;
        this.cause = cause;
        this.user = user;
    }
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

    add(this: mut<Blame>, entry: Misuse): void {
        if (this.recording.findings) {
            this.journal.add(entry);
        }
    }

    rewind(this: mut<Blame>, mark: uint32): void {
        this.journal.rewind(mark);
        while (this.marks.count() !== 0 && this.marks.at(this.marks.count() - 1) >= mark) {
            this.marks.pop();
            this.owners.pop();
        }
    }

    // Two reborrows can encounter each other while the later operand
    // is still being formed. A prior unrelated cut keeps its own cause.
    private together(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, cell: RegionId, by: OperationId): boolean {
        const support = ledger.supportOf(held, cell);
        const cuts = ledger.supports.at(support).breaks;
        if (ledger.supports.operations.count(cuts) === 0) {
            return false;
        }
        for (let i: uint32 = 0; i < ledger.supports.operations.count(cuts); i += 1) {
            const cut = ledger.supports.operations.at(cuts, i);
            if (!ledger.comparisons.simultaneous(cut.position, by.position)) {
                return false;
            }
        }
        const other = ledger.supports.operations.at(cuts, 0);
        const early = other.position < by.position;
        const site = spanOf(ledger, early ? by : other);
        const related = spanOf(ledger, early ? other : by);
        this.add(Misuse.plain(issueACCESS03, site, related));
        return true;
    }

    // False if the loan in the cell cannot be used. Then there is a finding.
    use(this: mut<Blame>, ledger: mut<Ledger>, held: mut<Lending>, cell: RegionId, operation: OperationId): boolean {
        const slot = ledger.rootOf(cell);
        const since = named(ledger, slot) ? null : ledger.scopes.filler(slot);
        const cause = this.search.cause(ledger, held, this.endings, cell, new Window(since, operation));
        if (cause === null) {
            return true;
        }
        const root = ledger.rootOf(cause);
        // A named loan identifies the right lost on the way. A name
        // for the owner of a loan field does not name that loan.
        const source = ledger.body.rows.slots.at(root);
        if (
            (source.name === null || source.content.owned()) &&
            this.together(ledger, held, cause, since ?? operation)
        ) {
            return false;
        }
        const place = spanOf(ledger, operation);
        if (named(ledger, root)) {
            const code = lateCode(ledger, held, cause);
            const site = since === null ? place : filledAt(ledger, slot, place);
            this.add(Misuse.advised(code, site, declared(ledger, root, site), ofInput(ledger, root, code)));
            return false;
        }
        const related = filledAt(ledger, slot, place);
        this.overlapping(ledger, held, new Broken(cell, cause, operation), related);
        const support = ledger.supportOf(held, cause);
        const whole = ledger.supports.whole(support);
        ledger.store(held, cause, whole);
        return false;
    }

    // Two loans go into one operation. `first` has made the one that has just begun. The one in the cell was made after it, but
    // it can depend on one that was there before.
    clash(
        this: mut<Blame>,
        ledger: mut<Ledger>,
        held: Lending,
        cell: RegionId,
        first: OperationId,
        now: OperationId,
    ): boolean {
        const before = first.position === 0 ? null : new Id<OperationRow>(first.position - 1);
        const window = new Window(before, new Id<OperationRow>(now.position + 1));
        const cause = this.search.cause(ledger, held, this.endings, cell, window);
        if (cause === null) {
            return true;
        }
        const root = ledger.rootOf(cause);
        const related = spanOf(ledger, first);
        const maker = ledger.makers.maker(cause, now) ?? ledger.makers.maker(cell, now);
        const site =
            maker === null
                ? filledAt(ledger, ledger.rootOf(cell), related)
                : ledger.evidence.filled(ledger.body.rows.operations.at(maker).origin);
        if (named(ledger, root)) {
            this.add(Misuse.plain(issueLOAN02, site, declared(ledger, root, site)));
        } else {
            this.add(Misuse.plain(issueACCESS03, site, related));
        }
        return false;
    }

    // The end of a pin. If a loan on the way was broken too, the operation that uses the place reports that one.
    unpin(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, pin: SlotId, operation: OperationId): void {
        const cells = ledger.storage.ofSlot(pin);
        const cell = cells.at(0);
        const window = new Window(ledger.scopes.filler(pin), operation);
        if (!this.search.alone(ledger, held, this.endings, cell, window)) {
            return;
        }
        const related = spanOf(ledger, ledger.scopes.filler(pin) ?? operation);
        this.overlapping(ledger, held, new Broken(cell, cell, operation), related);
    }

    // Each operation that has broken the loan of a temporary before its use.
    private overlapping(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, loan: Broken, related: Span): void {
        const support = ledger.supportOf(held, loan.cause);
        const breaks = ledger.supports.at(support).breaks;
        for (let position: uint32 = 0; position < ledger.supports.operations.count(breaks); position += 1) {
            const by = ledger.supports.operations.at(breaks, position);
            const maker = ledger.makers.maker(loan.cause, by) ?? ledger.makers.maker(loan.cell, by);
            const source =
                maker === null ? related : ledger.evidence.filled(ledger.body.rows.operations.at(maker).origin);
            this.add(
                Misuse.advised(
                    codeOf(ledger, by, issueACCESS03),
                    spanOf(ledger, by),
                    source,
                    earlier(ledger, by, loan.user),
                ),
            );
        }
    }

    // False if one of the loans in the cells cannot be used.
    useAll(
        this: mut<Blame>,
        ledger: mut<Ledger>,
        held: mut<Lending>,
        cells: IdList<Region>,
        operation: OperationId,
    ): boolean {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cell = cells.at(position);
            // Several loan positions can have the same cell. They follow each other.
            if (position !== 0 && cells.at(position - 1).same(cell)) {
                continue;
            }
            if (!this.use(ledger, held, cell, operation)) {
                return false;
            }
        }
        return true;
    }

    certain(this: mut<Blame>, ledger: Ledger, code: DiagnosticCode, operation: OperationId): void {
        const site = spanOf(ledger, operation);
        const waits = code.name === issueSUSPEND03.name;
        for (let position: uint32 = 0; position < ledger.unlocked.count(); position += 1) {
            const holder = ledger.unlocked.at(position);
            const loop = waits && isLoop(ledger.body.rows.slots.at(holder));
            const advice = loop ? ownSource : null;
            this.add(Misuse.advised(code, site, declared(ledger, holder, site), advice));
        }
    }

    // The result has waited for a finalizer. What has broken one of its loans is a finding by itself.
    waited(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, result: SlotId, returned: OperationId): void {
        const cells = ledger.storage.ofSlot(result);
        const related = spanOf(ledger, returned);
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cause = this.search.cause(ledger, held, this.endings, cells.at(position), new Window(null, returned));
            if (cause === null) {
                continue;
            }
            const support = ledger.supportOf(held, cause);
            const breaks = ledger.supports.at(support).breaks;
            for (let next: uint32 = 0; next < ledger.supports.operations.count(breaks); next += 1) {
                const by = ledger.supports.operations.at(breaks, next);
                this.add(Misuse.plain(codeOf(ledger, by, issueLOAN02), spanOf(ledger, by), related));
            }
        }
    }

    private known(slot: SlotId): boolean {
        for (let position: uint32 = 0; position < this.owners.count(); position += 1) {
            if (this.owners.at(position).same(slot)) {
                return true;
            }
        }
        return false;
    }

    // The hook of an owner uses its loans when control leaves by the edge.
    release(
        this: mut<Blame>,
        ledger: mut<Ledger>,
        held: Lending,
        slot: SlotId,
        cells: IdList<Region>,
        edge: Edge,
    ): void {
        for (let position: uint32 = 0; position < cells.count(); position += 1) {
            const cause = this.search.cause(
                ledger,
                held,
                this.endings,
                cells.at(position),
                new Window(null, edge.operation),
            );
            if (cause === null || !this.recording.findings || this.known(slot)) {
                continue;
            }
            this.owners.append(slot);
            this.marks.append(this.journal.count());
            const site = leaving(ledger, slot, edge);
            const root = ledger.rootOf(cause);
            const support = ledger.supportOf(held, cause);
            const lost = this.endings.needed(ledger, support);
            const code = lateCode(ledger, held, cause);
            if (named(ledger, root) || lost) {
                this.add(Misuse.plain(code, site, declared(ledger, root, site)));
            } else {
                const related = filledAt(ledger, slot, site);
                this.overlapping(ledger, held, new Broken(cells.at(position), cause, null), related);
            }
        }
    }
}

// The closing brace at the normal end of a scope, otherwise the operation that leaves it.
function leaving(ledger: Ledger, slot: SlotId, edge: Edge): Span {
    if (!edge.way.same(wayCompleted)) {
        return spanOf(ledger, edge.operation);
    }
    const scope = ledger.body.rows.slots.at(slot).scope;
    return ledger.evidence.span(ledger.scopes.closing(ledger.body, scope));
}
