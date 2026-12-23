import { Id } from "../base/id.js";
import { noMembers } from "../base/id-sets.js";
import { ArrayBuild, ClosureBuild, InterfaceBuild, Widen } from "../core/build.js";
import type { Call } from "../core/call.js";
import { type Inputs, resultOf } from "../core/inputs.js";
import type { Operation } from "../core/operation.js";
import { Slot, type SlotId } from "../core/slot.js";
import type { Region } from "../flow/regions.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Ledger, Lending } from "./access.js";
import { calleeOf, inputOf } from "./course.js";
import { Access, by, Entry, Way } from "./entries.js";
import { noSupport, type SupportId } from "./supports.js";

// The loans of a value, one for each loan position. Both paths or sources of one position count.
export function join(ledger: mut<Ledger>, loans: mut<List<SupportId>>, position: uint32, support: SupportId): void {
    while (rowCount(loans) <= position) appendRow(loans, noSupport());
    const before = rowAt(loans, position);
    const both = ledger.supports.union(before, support);
    exchangeRow(loans, position, both);
}

// All loans of what the operation takes over can be anywhere in the result.
export function pooled(ledger: mut<Ledger>, held: Lending, inputs: Inputs, row: Operation, loans: mut<List<SupportId>>): void {
    if (!is<ArrayBuild | ClosureBuild | InterfaceBuild | Widen>(row)) return;
    const hides = is<ClosureBuild | InterfaceBuild>(row);
    let all = noSupport();
    for (let position: uint32 = 0; position < inputs.count(); position += 1) {
        const input = inputs.at(position);
        if (!input.taken) continue;
        const slot: Slot = ledger.body.rows.slots.at(input.slot);
        const cells = ledger.storage.ofSlot(input.slot);
        for (let next: uint32 = 0; next < cells.count(); next += 1) {
            let support = ledger.supportOf(held, cells.at(next));
            const uses = hides && slot.content.owned() && ledger.evidence.loan(slot.type, next).cleanup;
            if (uses) support = ledger.supports.cleaning(support);
            all = ledger.supports.union(all, support);
        }
    }
    const result = resultOf(row);
    if (result === null) return;
    const slot: Slot = ledger.body.rows.slots.at(result);
    const count: uint32 = slot.content.owned() ? ledger.evidence.loanCount(slot.type) : 1;
    for (let position: uint32 = 0; position < count; position += 1) join(ledger, loans, position, all);
}

// The loans in the result of a call come from the inputs that the signature names.
export function promised(ledger: mut<Ledger>, held: Lending, row: Call, loans: mut<List<SupportId>>): void {
    if (row.result === null) return;
    const callee = calleeOf(ledger.body, row);
    const count = ledger.evidence.promiseCount(row.target, callee);
    ledger.work += count;
    for (let position: uint32 = 0; position < count; position += 1) {
        const promise = ledger.evidence.promise(row.target, callee, position);
        const value = inputOf(ledger.body, row, promise.input);
        if (!is<Id<Slot>>(value)) continue;
        const support = provided(ledger, held, value, promise.source, promise.access.read());
        join(ledger, loans, promise.result ?? 0, support);
    }
}

function provided(ledger: mut<Ledger>, held: Lending, input: SlotId, source: uint32 | null, reads: boolean): SupportId {
    const slot: Slot = ledger.body.rows.slots.at(input);
    const region = ledger.storage.slot(input);
    // The input ends with the call, so its own cells are not on the way.
    if (slot.content.owned()) {
        if (source === null) return noSupport();
        const cell = ledger.storage.position(region, slot.type, source);
        const support = ledger.supportOf(held, cell);
        return lent(ledger, noSupport(), support, by(noMembers<Region>()), reads);
    }
    const cell = ledger.storage.cell(region);
    const loan = ledger.supportOf(held, cell);
    if (source === null) return lent(ledger, noSupport(), loan, by(noMembers<Region>()), reads);
    let result = noSupport();
    for (let position: uint32 = 0; position < ledger.supports.entryCount(loan); position += 1) {
        const entry = ledger.supports.entryAt(loan, position);
        ledger.storage.know(entry.region, slot.type);
        const inner = ledger.storage.position(entry.region, slot.type, source);
        const support = ledger.supportOf(held, inner);
        const used = ledger.supports.cells.add(entry.way.through, inner);
        const needs = ledger.supports.cells.add(entry.way.needs, inner);
        result = lent(ledger, result, support, new Way(used, needs, null), reads);
    }
    return result;
}

// Adds the entries of a loan that is handed on.
function lent(ledger: mut<Ledger>, to: SupportId, from: SupportId, way: Way, reads: boolean): SupportId {
    let result = to;
    const count = ledger.supports.entryCount(from);
    for (let position: uint32 = 0; position < count; position += 1) {
        const entry = ledger.supports.entryAt(from, position);
        const through = ledger.supports.cells.union(entry.way.through, way.through);
        const needs = ledger.supports.cells.union(entry.way.needs, way.needs);
        const access = new Access(entry.access.changes && !reads, entry.access.pins, entry.access.cleans);
        // The result can refer to something inside of the place.
        result = ledger.supports.withEntry(result, new Entry(entry.region, access, new Way(through, needs, null)));
    }
    ledger.work += count;
    return result;
}
