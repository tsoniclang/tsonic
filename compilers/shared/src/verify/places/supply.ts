import { interiorEnclose, Interior, MachineTarget, interiorOpen } from "../../core/operations/machine.js";
import type { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { noMembers } from "../../base/identity/sets.js";
import {
    ArrayBuild,
    ArrayFill,
    Begin,
    ClosureBuild,
    InterfaceBuild,
    Join,
    Quoted,
    Widen,
} from "../../core/operations/build.js";
import { type Call } from "../../core/operations/call.js";
import { Advance, Await } from "../../core/operations/control.js";
import { type InputRun, resultOf } from "../../core/bodies/inputs.js";
import type { Operation } from "../../core/operations/operation.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { independent, type Ledger } from "./access.js";

import { calleeOf, inputOf } from "../effects/course.js";
import { Access, by, Entry, granted, type Reached, Way } from "../state/entries.js";
import { type Lending, noSupport, type SupportId } from "../state/supports.js";
import { landings, positionCells } from "../state/inside.js";

// The loans of a value, one for each loan position. Both paths or sources of one position count.
export function join(ledger: mut<Ledger>, loans: mut<List<SupportId>>, position: uint32, support: SupportId): void {
    while (rowCount(loans) <= position) {
        appendRow(loans, noSupport());
    }
    const before = rowAt(loans, position);
    const both = ledger.supports.union(before, support);
    exchangeRow(loans, position, both);
}

export function collect(ledger: mut<Ledger>, held: Lending, cells: IdList<Region>, loans: mut<List<SupportId>>): void {
    for (let position: uint32 = 0; position < cells.count(); position += 1) {
        const support = ledger.supportOf(held, cells.at(position));
        join(ledger, loans, position, support);
    }
}

// All loans of what the operation takes over can be anywhere in the result.
export function pooled(
    ledger: mut<Ledger>,
    held: Lending,
    inputs: InputRun,
    row: Operation,
    loans: mut<List<SupportId>>,
): void {
    if (!is<ArrayBuild | ClosureBuild | InterfaceBuild | Widen>(row)) {
        // A new object, a new text, an AST and zero values have no loan. What a task or a sequence gives was checked where it came from.
        if (resultOf(row) === null || is<Begin | ArrayFill | Join | Quoted | Await | Advance>(row)) {
            return;
        }
        throw new Error("The loans of this operation are not known");
    }
    const hides = is<ClosureBuild | InterfaceBuild>(row);
    let all = noSupport();
    for (let position: uint32 = 0; position < inputs.count(); position += 1) {
        const input = inputs.at(position);
        const slot: Slot = ledger.body.rows.slots.at(input.slot);
        const cells = ledger.storage.ofSlot(input.slot);
        for (let next: uint32 = 0; next < cells.count(); next += 1) {
            let support = ledger.supportOf(held, cells.at(next));
            const uses = hides && slot.content.owned() && ledger.evidence.loan(slot.type, next).cleanup;
            if (uses) {
                support = ledger.supports.cleaning(support);
            }
            all = ledger.supports.union(all, support);
        }
    }
    const result = resultOf(row);
    if (result === null) {
        return;
    }
    const slot: Slot = ledger.body.rows.slots.at(result);
    const count: uint32 = slot.content.owned() ? ledger.evidence.loanCount(slot.type) : 1;
    for (let position: uint32 = 0; position < count; position += 1) {
        join(ledger, loans, position, all);
    }
}

// Ownership of a cell payload or job transfers its stored loans. Other calls use origin promises.
export function callLoans(ledger: mut<Ledger>, held: Lending, row: Call, loans: mut<List<SupportId>>): void {
    const target = row.target;
    const cell =
        is<MachineTarget>(target) &&
        is<Interior>(target.operation) &&
        (interiorEnclose.same(target.operation.action) || interiorOpen.same(target.operation.action));
    if (cell || ledger.evidence.launches(target)) {
        const job = inputOf(ledger.body, row, cell ? 0 : 1);
        if (is<Id<Slot>>(job)) {
            const cells = ledger.storage.ofSlot(job);
            collect(ledger, held, cells, loans);
        }
        return;
    }
    const result = row.result;
    if (result === null) {
        return;
    }
    const output: Slot = ledger.body.rows.slots.at(result);
    const callee = calleeOf(ledger.body, row);
    const count = ledger.evidence.promiseCount(row.target, callee);
    ledger.work += count;
    for (let position: uint32 = 0; position < count; position += 1) {
        const promise = ledger.evidence.promise(row.target, callee, position);
        if (!promise.certain) {
            continue;
        }
        // The input can pool the dependencies of many elements. The field
        // invariant of the selected result still holds for every element.
        if (output.content.owned()) {
            const root = ledger.storage.slot(result);
            const cell = ledger.storage.position(root, output.type, promise.result);
            if (ledger.storage.noSource(cell)) {
                continue;
            }
        }
        const value = inputOf(ledger.body, row, promise.input);
        if (!is<Id<Slot>>(value)) {
            continue;
        }
        // An operation of the language lends the place itself, or a part of a list.
        const exact = is<MachineTarget>(row.target);
        const support = provided(ledger, held, value, promise.source, new Handed(promise.access.read(), exact, null));
        join(ledger, loans, promise.result, support);
    }
}

function provided(ledger: mut<Ledger>, held: Lending, input: SlotId, source: uint32 | null, handed: Handed): SupportId {
    const slot: Slot = ledger.body.rows.slots.at(input);
    const region = ledger.storage.slot(input);
    // The input ends with the call, so its own cells are not on the way.
    if (slot.content.owned()) {
        if (source === null) {
            return noSupport();
        }
        const cell = ledger.storage.position(region, slot.type, source);
        const support = ledger.supportOf(held, cell);
        return lent(ledger, noSupport(), support, by(noMembers<Region>()), handed);
    }
    const cell = ledger.storage.cell(region);
    const loan = ledger.supportOf(held, cell);
    if (source === null) {
        return lent(ledger, noSupport(), loan, by(noMembers<Region>()), handed);
    }
    let result = noSupport();
    for (let position: uint32 = 0; position < ledger.supports.entryCount(loan); position += 1) {
        const entry = ledger.supports.entryAt(loan, position);
        const places = landings(ledger.storage, ledger.supports, held, entry, slot.type);
        for (let next: uint32 = 0; next < rowCount(places); next += 1) {
            const place: Reached = rowAt(places, next);
            const cells = positionCells(ledger.storage, place.region, slot.type, source);
            for (let at: uint32 = 0; at < cells.count(); at += 1) {
                const support = ledger.supportOf(held, cells.at(at));
                // A mutable input can give away an entire stored value.
                // Only reborrowing its contents adds this cell as a parent.
                const transferred = slot.content.mutable() && !handed.reads;
                const part = new Handed(handed.reads, handed.exact, transferred ? null : cells.at(at));
                result = lent(ledger, result, support, place.way, part);
            }
        }
    }
    return result;
}

// How the called function hands a loan on.
class Handed implements ImplicitlyCopyable {
    readonly reads: boolean;
    // The result refers to the place that the input refers to, and not to any place inside of it or behind it.
    readonly exact: boolean;

    readonly parent: RegionId | null;

    constructor(reads: boolean, exact: boolean, parent: RegionId | null) {
        this.parent = parent;
        this.reads = reads;
        this.exact = exact;
    }
}

// Adds the entries of a loan that is handed on.
function lent(ledger: mut<Ledger>, to: SupportId, from: SupportId, way: Way, handed: Handed): SupportId {
    let result = to;
    const count = ledger.supports.entryCount(from);
    for (let position: uint32 = 0; position < count; position += 1) {
        const entry = ledger.supports.entryAt(from, position);
        // Only an independent stored read can outlive the way to its holder. Inspect the
        // original entry before a read result narrows the access of an exclusive loan.
        let through = entry.way.through;
        let needs = entry.way.needs;
        if (handed.parent !== null && !independent(entry)) {
            through = ledger.supports.cells.union(through, way.through);
            needs = ledger.supports.cells.union(needs, way.needs);
            through = ledger.supports.cells.add(through, handed.parent);
            needs = ledger.supports.cells.add(needs, handed.parent);
        }
        const access = new Access(entry.access.changes && !handed.reads, entry.access.pins, entry.access.cleans);
        const region = handed.exact ? entry.region : ledger.storage.inner(entry.region, null);
        const status = granted(ledger.operation());
        result = ledger.supports.withEntry(
            result,
            new Entry(region, access, new Way(through, needs, null, entry.way.extent, entry.way.readBacking), status),
        );
    }
    ledger.work += count;
    return result;
}
