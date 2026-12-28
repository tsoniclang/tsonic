import { Block } from "../../core/storage/block.js";
import { Test } from "../../core/operations/compute.js";
import { Advance, BreakExit, Choose, Element, Entry, Leave, Loop as Repeat, Produce, Scalar, Scope, Yield } from "../../core/operations/control.js";
import type { LoopId, ScopeId } from "../../core/storage/marks.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { ArmStep, ElementStep, type Taken, EntryStep } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindAbsence, kindChar, kindBoolean, kindUnion, kindString, kindUInt32, hasEntries, kindEntry, kindAsyncSequence } from "../../types/domains/domains.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { DirectCall, type ExpressionId } from "../../typing/rows/expressions.js";
import type { LocalId } from "../../typing/rows/locals.js";
import { CursorCalls, type Bound, type Iteration, type Relaying } from "../../typing/rows/statements.js";
import { directed } from "../calls/calls.js";
import { granted } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { extended, through } from "../places/places.js";
import { widen } from "../places/unions.js";
import { explicit, read } from "../places/transfers.js";
import { install } from "../values/values.js";

// One loop over the values of a source. Between `open` and `close` the current block is that of one round.
export class Walk implements ImplicitlyCopyable {
    private readonly origin: Origin;
    private readonly scope: ScopeId;
    private readonly round: ScopeId;
    private readonly loop: LoopId;
    private readonly source: SlotId;
    private readonly cursor: SlotId | null;

    private constructor(origin: Origin, frame: mut<Frame>, scope: ScopeId, source: SlotId, cursor: SlotId | null) {
        this.origin = origin;
        this.scope = scope;
        this.source = source;
        this.cursor = cursor;
        this.loop = frame.builder.loop();
        this.round = frame.builder.scope();
    }

    // Null if the work is refused, or if the path ends in the source.
    static open(frame: mut<Frame>, rows: TypedRows, node: NodeId, source: ExpressionId,
        bound: Bound | null): Walk | null {
        const stepped = bound === null;
        const outer = frame.loop();
        const scope = frame.builder.scope();
        frame.begin(scope, outer);
        const row = rows.expressions.at(source);
        const origin = new Origin(row.node, roleWritten);
        const mode = stepped ? ownedPassing : readPassing;
        // A sequence contains no loans, so the temporaries of its expression end first.
        if (stepped) frame.beginExpression();
        const value = granted(frame, rows, source, mode);
        if (frame.stopped()) return null;
        const kept = frame.builder.kept(row.type, mode, scope);
        install(frame, origin, kept, value);
        if (stepped) frame.endExpression(origin);
        if (value === null) {
            const block = frame.end();
            frame.emit(new Origin(node, roleWritten), new Scope(scope, block));
            return null;
        }
        // All exits must end the cursor before the storage of a temporary source.
        if (is<CursorCalls>(bound)) frame.beginExpression();
        const cursor = is<CursorCalls>(bound) ? called(frame, rows, kept, bound.iterate) : null;
        const walk = new Walk(new Origin(node, roleWritten), frame, scope, kept, cursor);
        const enclosing = frame.scope();
        frame.begin(enclosing, walk.loop);
        frame.begin(walk.round, walk.loop);
        return walk;
    }

    private leave(frame: mut<Frame>): Block {
        frame.arm();
        frame.emit(this.origin, new Leave(new BreakExit(this.loop)));
        return frame.end();
    }

    private part(frame: mut<Frame>, rows: TypedRows, item: LocalId, index: SlotId, key: boolean): void {
        const local = rows.locals.at(item);
        const map = through(frame, this.source);
        const step = frame.builder.rows.steps.add(new EntryStep(index, key, local.type));
        const place = extended(frame, map, step, local.type);
        const value = read(frame, local.site, place, readPassing);
        frame.declare(item, local);
        const slot = frame.slot(item);
        install(frame, new Origin(local.site, roleWritten), slot, value);
    }

    // The next value of the sequence, in a temporary.
    step(frame: mut<Frame>, element: TypeId): SlotId {
        const end = this.leave(frame);
        const next = frame.temporary(element);
        const waits = frame.targets.kind(frame.builder.rows.slots.at(this.source).type).same(kindAsyncSequence);
        frame.emit(this.origin, new Advance(this.source, new Produce(next, waits), end));
        return next;
    }

    private advance(frame: mut<Frame>, rows: TypedRows, bound: CursorCalls): Taken | null {
        const cursor = this.cursor;
        if (cursor === null) throw new Error("Missing cursor");
        const next = called(frame, rows, cursor, bound.next);
        const row = rows.expressions.at(bound.next);
        const result = through(frame, next);
        const logical = frame.targets.primitive(kindBoolean);
        const empty = frame.temporary(logical);
        const absence = frame.targets.primitive(kindAbsence);
        const arms = frame.builder.rows.pool.single(absence);
        frame.emit(this.origin, new Test(empty, result, arms, null, row.type));
        const end = this.leave(frame);
        const check = frame.builder.place(empty);
        frame.emit(this.origin, new Choose(check, end, new Block(0, 0)));
        if (frame.targets.kind(bound.item).same(kindUnion)) return widen(frame, row, row.type, bound.item, next);
        const arm = frame.builder.rows.steps.add(new ArmStep(bound.item));
        const value = extended(frame, result, arm, bound.item);
        return bound.lent ? read(frame, row.node, value, readPassing) : explicit(frame, row.node, value, true);
    }

    // A built-in traversal owns its progress. Bind only the item of this round.
    item(frame: mut<Frame>, rows: TypedRows, action: Iteration): void {
        const item = action.item;
        const bound = action.bound;
        const local = rows.locals.at(item);
        let value: Taken | null = null;
        if (bound === null) value = this.step(frame, local.type);
        else if (is<CursorCalls>(bound)) value = this.advance(frame, rows, bound);
        else {
            const kind = frame.targets.kind(bound);
            const end = this.leave(frame);
            if (hasEntries(kind)) {
                const type = frame.targets.primitive(kindEntry);
                const entry = frame.temporary(type);
                frame.emit(this.origin, new Advance(this.source, new Entry(entry), end));
                this.part(frame, rows, item, entry, true);
                const other = rows.locals.valueOf(item);
                if (other !== null) this.part(frame, rows, other, entry, false);
                return;
            }
            const type = kind.same(kindString) ? frame.targets.primitive(kindChar) : frame.targets.primitive(kindUInt32);
            const next = frame.temporary(type);
            if (kind.same(kindString)) {
                frame.emit(this.origin, new Advance(this.source, new Scalar(next), end));
                value = next;
            } else {
                frame.emit(this.origin, new Advance(this.source, new Element(next), end));
                const list = through(frame, this.source);
                const step = frame.builder.rows.steps.add(new ElementStep(next, local.type, null));
                const element = extended(frame, list, step, local.type);
                value = read(frame, local.site, element, readPassing);
            }
        }
        frame.declare(item, local);
        const slot = frame.slot(item);
        install(frame, new Origin(local.site, roleWritten), slot, value);
    }

    close(frame: mut<Frame>): void {
        const round = frame.end();
        frame.emit(this.origin, new Scope(this.round, round));
        const body = frame.end();
        const step = new Block(0, 0);
        frame.emit(this.origin, new Repeat(this.loop, body, step));
        if (this.cursor !== null) frame.endExpression(this.origin);
        const block = frame.end();
        frame.emit(this.origin, new Scope(this.scope, block));
    }
}

// The result lives in the surrounding scope. The call owns the short loan of its receiver.
function called(frame: mut<Frame>, rows: TypedRows, receiver: SlotId, id: ExpressionId): SlotId {
    const row = rows.expressions.at(id);
    const call = row.meaning;
    if (!is<DirectCall>(call)) throw new Error("Expected a cursor method");
    const mode = call.target.header.receiver;
    if (mode === null) throw new Error("Missing cursor receiver");
    const access = frame.targets.resultAccess(call.target);
    const scope = frame.scope();
    const result = mode.read() ? frame.builder.kept(row.type, access, scope) : frame.builder.loan(row.type, access, scope);
    frame.beginExpression();
    const place = through(frame, receiver);
    const input = read(frame, row.node, place, mode);
    const argument = frame.builder.rows.taken.add(input);
    const run = frame.builder.rows.pool.single(argument);
    const answer = directed(frame, row, call, run);
    const origin = new Origin(row.node, roleWritten);
    install(frame, origin, result, answer);
    frame.endExpression(origin);
    return result;
}

// Each item of the other sequence goes on to whoever asks this one.
export function relay(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Relaying): void {
    const walk = Walk.open(frame, rows, node, action.source, null);
    if (walk === null) return;
    const item = walk.step(frame, action.element);
    frame.emit(new Origin(node, roleWritten), new Yield(item));
    walk.close(frame);
}
