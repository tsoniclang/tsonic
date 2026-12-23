import { Id } from "../base/id.js";
import { Block } from "../core/block.js";
import { Arithmetic, Compare } from "../core/compute.js";
import { Advance, BreakExit, Choose, Leave, Loop as Repeat, Scope, Yield } from "../core/control.js";
import type { LoopId, ScopeId } from "../core/marks.js";
import { Origin, roleWritten } from "../core/origin.js";
import { ElementStep, type Operand, type Taken } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import { domainUInt32 } from "../names/standard.js";
import { is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { opAdd } from "../syntax/operators.js";
import { kindBoolean, kindUInt32 } from "../types/domains.js";
import { modeWrapping, NumericOperation, relationLess } from "../types/operators.js";
import { ownedPassing, readPassing, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "../typing/body.js";
import type { ExpressionId } from "../typing/expressions.js";
import type { LocalId } from "../typing/locals.js";
import type { Relaying } from "../typing/statements.js";
import { lengthOf, unsigned } from "./arrays.js";
import { granted } from "./expressions.js";
import type { Frame } from "./frame.js";
import { extended, through } from "./places.js";
import { read } from "./transfers.js";
import { install, operand } from "./values.js";

// One loop over the values of a source. Between `open` and `close` the current block is that of one round.
export class Walk implements ImplicitlyCopyable {
    private readonly origin: Origin;
    private readonly scope: ScopeId;
    private readonly round: ScopeId;
    private readonly loop: LoopId;
    // The source. The other two are null for a sequence.
    private readonly source: SlotId;
    private readonly index: SlotId | null;
    private readonly count: Operand | null;

    private constructor(origin: Origin, frame: mut<Frame>, scope: ScopeId, source: SlotId, count: Operand | null) {
        this.origin = origin;
        this.scope = scope;
        this.source = source;
        this.count = count;
        this.index = count === null ? null : first(frame, origin);
        this.loop = frame.builder.loop();
        this.round = frame.builder.scope();
    }

    // Null if the work is refused, or if the path ends in the source.
    static open(frame: mut<Frame>, rows: TypedRows, node: NodeId, source: ExpressionId,
        bound: TypeId | null): Walk | null {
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
        const count = bound === null ? null : counted(frame, origin, kept, bound);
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

    // The next value of the sequence, in a temporary.
    step(frame: mut<Frame>, element: TypeId): SlotId {
        const end = this.leave(frame);
        const next = frame.temporary(element);
        frame.emit(this.origin, new Advance(next, this.source, end));
        return next;
    }

    // A loan of the next element, or the next value of a sequence, in the local of the item.
    item(frame: mut<Frame>, rows: TypedRows, item: LocalId): void {
        const local = rows.locals.at(item);
        const origin = new Origin(local.site, roleWritten);
        const index = this.index;
        const count = this.count;
        let value: Taken | null = null;
        if (index === null || count === null) value = this.step(frame, local.type);
        else {
            const logical = frame.targets.primitive(kindBoolean);
            const valid = frame.temporary(logical);
            const position = operand(frame, index);
            frame.emit(this.origin, new Compare(valid, relationLess, domainUInt32, position, count));
            const end = this.leave(frame);
            const test = frame.builder.place(valid);
            frame.emit(this.origin, new Choose(test, new Block(0, 0), end));
            const list = through(frame, this.source);
            const step = frame.builder.rows.steps.add(new ElementStep(index, local.type));
            const element = extended(frame, list, step, local.type);
            value = read(frame, local.site, element, readPassing);
        }
        frame.declare(item, local);
        const slot = frame.slot(item);
        install(frame, origin, slot, value);
    }

    close(frame: mut<Frame>): void {
        const round = frame.end();
        frame.emit(this.origin, new Scope(this.round, round));
        const body = frame.end();
        frame.begin(this.scope, this.loop);
        const index = this.index;
        if (index !== null) {
            frame.beginExpression();
            const type = frame.targets.primitive(kindUInt32);
            const next = frame.temporary(type);
            const one = unsigned(frame, 1);
            const operation = new NumericOperation(opAdd, domainUInt32, modeWrapping);
            const left = operand(frame, index);
            const right = operand(frame, one);
            frame.emit(this.origin, new Arithmetic(next, operation, left, right, false));
            install(frame, this.origin, index, next);
            frame.endExpression(this.origin);
        }
        const step = frame.end();
        frame.emit(this.origin, new Repeat(this.loop, body, step));
        const block = frame.end();
        frame.emit(this.origin, new Scope(this.scope, block));
    }
}

function first(frame: mut<Frame>, origin: Origin): SlotId {
    const type = frame.targets.primitive(kindUInt32);
    const scope = frame.scope();
    const index = frame.builder.kept(type, ownedPassing, scope);
    const zero = unsigned(frame, 0);
    install(frame, origin, index, zero);
    return index;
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
