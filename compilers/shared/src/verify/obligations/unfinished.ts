import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureBuild } from "../../core/operations/build.js";
import { type Call, elementUse } from "../../core/operations/call.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import { CaptureSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import { issueARROW02, issueFINISH02 } from "../../diagnostics/codes.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Misuse } from "../places/journal.js";
import { hole, stateOf } from "./holdings.js";
import type { Holdings, Records } from "../places/records.js";
import { whole } from "../state/state.js";

// A value that somebody has to finish is put where nobody can.

// A closure has no point where it finishes what it owns.
export function refused(records: Records, body: Body, slot: SlotId): boolean {
    const row = body.rows.slots.at(slot);
    return row.content.owned() && records.evidence.obliged(row.type) !== null;
}

// Nothing can be moved out of shared storage.
export function stored(records: mut<Records>, body: Body, row: Call, operation: OperationId): void {
    const target = elementUse(row.target);
    if (target !== null && target.use.adds) {
        listed(records, target.type, operation);
    }
    const result = row.result;
    if (result === null || !records.evidence.stores(row.target)) {
        return;
    }
    const definition = records.evidence.obliged(body.rows.slots.at(result).type);
    const site = records.span(operation);
    if (definition !== null) {
        records.blame(Misuse.plain(issueFINISH02, site, definition));
    }
}

// Nobody can finish an item that is left behind when an asynchronous sequence is closed.
export function delivered(records: mut<Records>, body: Body, item: SlotId, operation: OperationId): void {
    const row = body.rows.slots.at(item);
    const definition = row.content.owned() ? records.evidence.obliged(row.type) : null;
    const site = records.span(operation);
    if (definition !== null) {
        records.blame(Misuse.plain(issueFINISH02, site, definition));
    }
}

// Insertion into a list, map or raw block cannot discharge an element duty.
export function listed(records: mut<Records>, type: TypeId, operation: OperationId): void {
    if (records.evidence.element(type) === null) {
        return;
    }
    const definition = records.evidence.obliged(type);
    const site = records.span(operation);
    if (definition !== null) {
        records.blame(Misuse.plain(issueFINISH02, site, definition));
    }
}

export function enclosed(records: mut<Records>, body: Body, row: ClosureBuild): void {
    for (let position: uint32 = 0; position < row.captures.count; position += 1) {
        const capture = body.rows.captures.at(body.rows.pool.at(row.captures, position));
        const root = body.rows.places.at(capture.source).root;
        const value = capture.value;
        if (!is<Id<Slot>>(root) || !refused(records, body, value)) {
            continue;
        }
        const source = body.rows.slots.at(root);
        // The arrow around this one has the finding.
        if (is<CaptureSlot>(source.role)) {
            continue;
        }
        const name = source.name;
        const related = name === null ? null : records.evidence.declaration(name.origin);
        const site = records.evidence.span(capture.use);
        records.blame(Misuse.plain(issueARROW02, site, related));
    }
}

// The next call of the closure needs everything that it owns.
export function keepCaptures(records: mut<Records>, body: Body, held: Holdings, edge: Edge): void {
    if (records.evidence.singleUseRoot()) {
        return;
    }
    for (let position: uint32 = 0; position < body.captures.count; position += 1) {
        const slot = body.rows.pool.at(body.captures, position);
        // The arrow was refused for this value.
        if (refused(records, body, slot)) {
            continue;
        }
        const subject = records.subjects.slot(slot);
        const there = whole(stateOf(records.subjects, held, subject));
        if (there && hole(records.subjects, held, subject) === null) {
            continue;
        }
        const site = records.span(edge.operation);
        const related = records.source(subject, site);
        records.blame(Misuse.plain(issueARROW02, site, related));
    }
}
