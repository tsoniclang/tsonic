import { Id } from "../../../src/base/identity/id.js";
import { Finalizer, Handler, Leave, Protect, Scope, ThrowExit } from "../../../src/core/operations/control.js";
import { Run, type DirectRows } from "../../../src/core/storage/run.js";
import { ScopeMark } from "../../../src/core/storage/marks.js";
import { localSlot } from "../../../src/core/storage/slot.js";
import { type Always, always, ByFlag, Flag, Release } from "../../../src/core/bodies/release.js";
import { appendRow, rowCount } from "../../../src/platform/list.js";
import type { mut, uint32 } from "../../../src/platform/core.js";
import { placeAt, slotAt, typeAt } from "./builder.tsonic.js";
import { addSlot, Bit, Branch, Change, type Draft, Ending, type Piece } from "./bodies.tsonic.js";
import { add, lastBlock } from "./operations.tsonic.js";

// Scopes, and what they release.
export function scope(draft: mut<Draft>): uint32 {
    const mark = draft.code.scopes.add(new ScopeMark());
    draft.scopes.append(mark);
    return mark.position;
}
export function scoped(draft: mut<Draft>, mark: uint32): void {
    const body = lastBlock(draft);
    const outside = draft.scopes.count() - 1;
    draft.scopes.truncate(outside);
    add(draft, new Scope(new Id<ScopeMark>(mark), body));
}
export function protects(draft: mut<Draft>, error: uint32, pending: uint32): void {
    let finalizer: Finalizer | null = null;
    if (pending !== 0) {
        finalizer = new Finalizer(slotAt(pending - 1), lastBlock(draft));
    }
    let handler: Handler | null = null;
    if (error !== 0) {
        handler = new Handler(slotAt(error - 1), lastBlock(draft));
    }
    const body = lastBlock(draft);
    add(draft, new Protect(body, handler, finalizer));
}
export function raises(draft: mut<Draft>, error: uint32): void {
    add(draft, new Leave(new ThrowExit(slotAt(error))));
}
export function errorSlot(draft: mut<Draft>, type: uint32): uint32 {
    return addSlot(draft, localSlot, type, 2).position;
}
export function operationCount(draft: Draft): uint32 {
    return draft.code.operations.count();
}
export function lastOperation(draft: Draft): uint32 {
    return draft.code.operations.count() - 1;
}

export function pieceCount(draft: Draft): uint32 {
    return rowCount(draft.pieces);
}

export function release(draft: mut<Draft>, source: uint32, type: uint32, flag: uint32, plain: boolean): void {
    const guard: Always | ByFlag = flag === 0 ? always : new ByFlag(new Id<Flag>(flag - 1));
    appendRow<Piece>(draft.pieces, new Release(placeAt(source), typeAt(type), guard, plain, false));
}

export function selectEnds(draft: mut<Draft>, flag: uint32, first: uint32, second: uint32): void {
    appendRow<Piece>(draft.pieces, new Branch(flag, first, second));
}

export function batch(draft: mut<Draft>, first: uint32): uint32 {
    const count = rowCount(draft.pieces) - first;
    appendRow(draft.batches, new Run<Piece, DirectRows>(first, count));
    return rowCount(draft.batches);
}

export function exit(draft: mut<Draft>, mark: uint32, operation: uint32, event: string, group: uint32): void {
    appendRow(draft.exits, new Ending(mark, operation, event, group));
}

export function changeCount(draft: Draft): uint32 {
    return rowCount(draft.changes);
}

export function change(draft: mut<Draft>, operation: uint32, event: string, unless: uint32, value: boolean): void {
    appendRow(draft.changes, new Change(operation, event, unless, value));
}

export function bit(draft: mut<Draft>, scope: uint32, start: boolean, first: uint32): void {
    const events = new Run<Change, DirectRows>(first, rowCount(draft.changes) - first);
    appendRow(draft.bits, new Bit(scope, start, events));
}

export function operationFacts(draft: mut<Draft>, previous: uint32, completes: boolean): void {
    draft.byHand = true;
    draft.previous.append(previous);
    draft.completes.append(completes ? 1 : 0);
}
