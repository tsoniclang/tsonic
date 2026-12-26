import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Block } from "../../core/storage/block.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { Arithmetic, Compare } from "../../core/operations/compute.js";
import { Advance, BreakExit, Choose, Leave, Loop as Repeat, Scope, Yield } from "../../core/operations/control.js";
import type { LoopId, ScopeId } from "../../core/storage/marks.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { ElementStep, type Operand, type Taken, EntryStep } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { Error, is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { opAdd } from "../../syntax/tokens/operators.js";
import { kindBoolean, kindString, kindUInt32, hasEntries, kindEntry, kindAsyncSequence } from "../../types/domains/domains.js";
import { type BuiltIn, builtCodeAt, builtWidth, builtFirst, builtFollowing } from "../../types/builtins/operations.js";
import { modeWrapping, NumericOperation, relationLess } from "../../types/domains/operators.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { DirectCall, type ExpressionId } from "../../typing/rows/expressions.js";
import type { LocalId } from "../../typing/rows/locals.js";
import { Asking, type Bound, type Iteration, type Relaying } from "../../typing/rows/statements.js";
import { lengthOf, unsigned } from "../expressions/arrays.js";
import { directed } from "../calls/calls.js";
import { granted } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { extended, through } from "../places/places.js";
import { present } from "../expressions/resources.js";
import { read } from "../places/transfers.js";
import { install, operand } from "../values/values.js";

// One loop over the values of a source. Between `open` and `close` the current block is that of one round.
export class Walk implements ImplicitlyCopyable {
    private readonly origin: Origin;
    private readonly scope: ScopeId;
    private readonly round: ScopeId;
    private readonly loop: LoopId;
    // Whether the index counts the units of a text. Then it goes on with each character.
    private readonly characters: boolean;
    // Whether the index is an entry of a map or a set.
    private readonly entries: boolean;
    // The source. The index is null for a sequence, and the count also for entries.
    private readonly source: SlotId;
    private readonly index: SlotId | null;
    private readonly count: Operand | null;

    private constructor(origin: Origin, frame: mut<Frame>, scope: ScopeId, source: SlotId, count: Operand | null) {
        this.origin = origin;
        this.scope = scope;
        this.source = source;
        this.count = count;
        const kind = frame.targets.kind(frame.builder.rows.slots.at(source).type);
        const entries = hasEntries(kind);
        this.characters = kind.same(kindString);
        this.entries = entries;
        this.index = entries ? entry(frame, origin, source, null) : count === null ? null : first(frame, origin);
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
        const kept = frame.builder.kept(row.type, mode, scope);
        // A sequence contains no loans, so the temporaries of its expression end first.
        if (stepped) frame.beginExpression();
        const value = granted(frame, rows, source, mode);
        if (frame.stopped()) return null;
        install(frame, origin, kept, value);
        if (stepped) frame.endExpression(origin);
        if (value === null) {
            const block = frame.end();
            frame.emit(new Origin(node, roleWritten), new Scope(scope, block));
            return null;
        }
        const count = bound === null ? null : is<Asking>(bound) ? supplied(frame, rows, kept, bound.count)
            : hasEntries(frame.targets.kind(bound)) ? null : counted(frame, origin, kept, bound);
        const walk = new Walk(new Origin(node, roleWritten), frame, scope, kept, count);
        frame.begin(scope, walk.loop);
        frame.begin(walk.round, walk.loop);
        return walk;
    }

    private leave(frame: mut<Frame>): Block {
        frame.arm();
        frame.emit(this.origin, new Leave(new BreakExit(this.loop)));
        return frame.end();
    }

    private unless(frame: mut<Frame>, valid: SlotId): void {
        const end = this.leave(frame);
        const test = frame.builder.place(valid);
        frame.emit(this.origin, new Choose(test, new Block(0, 0), end));
    }

    // Loans of the key and of the value of the entry, or only of the key in a set.
    private entry(frame: mut<Frame>, rows: TypedRows, item: LocalId, index: SlotId): void {
        const valid = present(frame, this.origin, index);
        this.unless(frame, valid);
        this.part(frame, rows, item, index, true);
        const other = rows.locals.valueOf(item);
        if (other !== null) this.part(frame, rows, other, index, false);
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
        frame.emit(this.origin, new Advance(next, this.source, end, waits));
        return next;
    }

    // A loan of the next element, or the next value of a sequence, in the local of the item.
    item(frame: mut<Frame>, rows: TypedRows, action: Iteration): void {
        const item = action.item;
        const bound = action.bound;
        const local = rows.locals.at(item);
        const origin = new Origin(local.site, roleWritten);
        const index = this.index;
        const count = this.count;
        let value: Taken | null = null;
        if (index !== null && this.entries) {
            this.entry(frame, rows, item, index);
            return;
        }
        if (index === null || count === null) value = this.step(frame, local.type);
        else {
            const logical = frame.targets.primitive(kindBoolean);
            const valid = frame.temporary(logical);
            const position = operand(frame, index);
            frame.emit(this.origin, new Compare(valid, relationLess, domainUInt32, position, count));
            this.unless(frame, valid);
            if (this.characters) {
                value = this.character(frame, index);
                frame.declare(item, local);
                const slot = frame.slot(item);
                install(frame, origin, slot, value);
                return;
            }
            if (is<Asking>(bound)) value = called(frame, rows, this.source, bound.at, index);
            else {
                const list = through(frame, this.source);
                const step = frame.builder.rows.steps.add(new ElementStep(index, local.type, null));
                const element = extended(frame, list, step, local.type);
                value = read(frame, local.site, element, readPassing);
            }
        }
        frame.declare(item, local);
        const slot = frame.slot(item);
        install(frame, origin, slot, value);
    }

    private advance(frame: mut<Frame>, index: SlotId, width: Taken): void {
        const type = frame.targets.primitive(kindUInt32);
        const next = frame.temporary(type);
        const operation = new NumericOperation(opAdd, domainUInt32, modeWrapping);
        const left = operand(frame, index);
        const right = operand(frame, width);
        frame.emit(this.origin, new Arithmetic(next, operation, left, right, false));
        install(frame, this.origin, index, next);
    }

    // The character that begins at the index. The index goes on behind it.
    private character(frame: mut<Frame>, index: SlotId): SlotId {
        const node = this.origin.node;
        const place = through(frame, this.source);
        const lent = read(frame, node, place, readPassing);
        const reached = frame.builder.place(index);
        const at = read(frame, node, reached, ownedPassing);
        const code = asked(frame, this.origin, builtCodeAt, lent, at);
        const found = frame.builder.place(code);
        const copied = read(frame, node, found, ownedPassing);
        const width = asked(frame, this.origin, builtWidth, copied, null);
        this.advance(frame, index, width);
        return code;
    }

    close(frame: mut<Frame>): void {
        const round = frame.end();
        frame.emit(this.origin, new Scope(this.round, round));
        const body = frame.end();
        frame.begin(this.scope, this.loop);
        const index = this.index;
        if (index !== null && this.entries) {
            frame.beginExpression();
            const next = entry(frame, this.origin, this.source, index);
            install(frame, this.origin, index, next);
            frame.endExpression(this.origin);
        } else if (index !== null && !this.characters) {
            frame.beginExpression();
            const one = unsigned(frame, 1);
            this.advance(frame, index, one);
            frame.endExpression(this.origin);
        }
        const step = frame.end();
        frame.emit(this.origin, new Repeat(this.loop, body, step));
        const block = frame.end();
        frame.emit(this.origin, new Scope(this.scope, block));
    }
}

// A number about the units of a text.
function asked(frame: mut<Frame>, origin: Origin, operation: BuiltIn, one: Taken, two: Taken | null): SlotId {
    let inputs = new IdList<Taken>();
    inputs.append(frame.builder.rows.taken.add(one));
    if (two !== null) inputs.append(frame.builder.rows.taken.add(two));
    const run = frame.builder.rows.pool.run(inputs);
    const type = frame.targets.primitive(kindUInt32);
    const result = frame.temporary(type);
    const target = new BuiltInTarget(operation, frame.targets.primitive(kindString), null);
    frame.emit(origin, new Call(result, target, run));
    return result;
}

// The first entry in a slot of its own, or in a temporary the one after another.
function entry(frame: mut<Frame>, origin: Origin, source: SlotId, before: SlotId | null): SlotId {
    const place = through(frame, source);
    const map = read(frame, origin.node, place, readPassing);
    let inputs = new IdList<Taken>();
    inputs.append(frame.builder.rows.taken.add(map));
    if (before !== null) {
        const reached = frame.builder.place(before);
        const copied = read(frame, origin.node, reached, ownedPassing);
        inputs.append(frame.builder.rows.taken.add(copied));
    }
    const run = frame.builder.rows.pool.run(inputs);
    const type = frame.targets.primitive(kindEntry);
    const result = frame.temporary(type);
    const target = new BuiltInTarget(before === null ? builtFirst : builtFollowing, frame.builder.rows.slots.at(source).type, null);
    frame.emit(origin, new Call(result, target, run));
    if (before !== null) return result;
    const scope = frame.scope();
    const kept = frame.builder.kept(type, ownedPassing, scope);
    install(frame, origin, kept, result);
    return kept;
}

function first(frame: mut<Frame>, origin: Origin): SlotId {
    const type = frame.targets.primitive(kindUInt32);
    const scope = frame.scope();
    const index = frame.builder.kept(type, ownedPassing, scope);
    const zero = unsigned(frame, 0);
    install(frame, origin, index, zero);
    return index;
}

// A function of `Indexed` for the source, and for the position if there is one.
function called(frame: mut<Frame>, rows: TypedRows, source: SlotId, id: ExpressionId, position: SlotId | null): SlotId | null {
    const row = rows.expressions.at(id);
    const call = row.meaning;
    if (!is<DirectCall>(call)) throw new Error("Expected a call of a loop");
    const place = through(frame, source);
    const lent = read(frame, row.node, place, readPassing);
    let inputs = new IdList<Taken>();
    inputs.append(frame.builder.rows.taken.add(lent));
    if (position !== null) {
        const reached = frame.builder.place(position);
        const at = read(frame, row.node, reached, readPassing);
        inputs.append(frame.builder.rows.taken.add(at));
    }
    const run = frame.builder.rows.pool.run(inputs);
    return directed(frame, row, call, run);
}

// The number that the source says before the first round.
function supplied(frame: mut<Frame>, rows: TypedRows, source: SlotId, id: ExpressionId): Operand {
    const now = called(frame, rows, source, id, null);
    const domain = frame.targets.primitive(kindUInt32);
    const scope = frame.scope();
    const count = frame.builder.kept(domain, ownedPassing, scope);
    install(frame, new Origin(rows.expressions.at(id).node, roleWritten), count, now);
    return frame.builder.place(count);
}

// The number of elements cannot change during the loop.
function counted(frame: mut<Frame>, origin: Origin, source: SlotId, bound: TypeId): Operand {
    const list = through(frame, source);
    const now = lengthOf(frame, origin.node, list, bound);
    if (!is<Id<Slot>>(now)) return now;
    const domain = frame.targets.primitive(kindUInt32);
    const scope = frame.scope();
    const count = frame.builder.kept(domain, ownedPassing, scope);
    install(frame, origin, count, now);
    return frame.builder.place(count);
}

// Each item of the other sequence goes on to whoever asks this one.
export function relay(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Relaying): void {
    const walk = Walk.open(frame, rows, node, action.source, null);
    if (walk === null) return;
    const item = walk.step(frame, action.element);
    frame.emit(new Origin(node, roleWritten), new Yield(item));
    walk.close(frame);
}
