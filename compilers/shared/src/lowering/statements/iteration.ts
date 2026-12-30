import {
    Acquire,
    type BindingRef,
    Close,
    Resume,
    Deliver,
    Leave as LeavePhase,
    Observe as ObservePhase,
    type Point,
    ProofOnly as ProofOnlyPhase,
    Request as RequestPhase,
} from "../../core/bodies/structure.js";
import type { Child, Pause } from "../../core/bodies/links.js";
import { Read } from "../../core/bodies/expressions.js";
import { LocalDeclaration } from "../../core/bodies/builder.js";
import {
    Offer,
    Evaluate,
    LoopControl,
    Producer,
    type Protocol,
    Traversal,
    TraversalBounds,
} from "../../core/bodies/statements.js";
import { Move, Write } from "../../core/operations/transfer.js";
import { pause } from "../frame/occurrences.js";
import { Block } from "../../core/storage/block.js";
import { Test } from "../../core/operations/compute.js";
import {
    Advance,
    BreakExit,
    Choose,
    Element,
    Leave,
    Loop as Repeat,
    Produce,
    Scalar,
    Scope,
    Yield,
} from "../../core/operations/control.js";
import type { LoopId, ScopeId } from "../../core/storage/marks.js";
import { Origin, roleTemporary, roleWritten } from "../../core/storage/origin.js";
import { ArmStep, ElementStep, type Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, is, type ImplicitlyCopyable, move, type mut, type owned } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import {
    kindAbsence,
    kindChar,
    kindBoolean,
    kindUnion,
    kindString,
    kindUInt32,
    kindAsyncSequence,
} from "../../types/domains/domains.js";
import { ownedPassing, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { DirectCall, type ExpressionId } from "../../typing/rows/expressions.js";
import { CursorCalls, type Bound, type Iteration, type Relaying } from "../../typing/rows/statements.js";
import { directed } from "../calls/calls.js";
import { granted } from "../expressions/expressions.js";
import type { Frame } from "../frame/frame.js";
import { extended, through } from "../places/places.js";
import { widen } from "../places/unions.js";
import { copied, explicit, read } from "../places/transfers.js";
import { install } from "../values/values.js";

// One loop over the values of a source. Between `open` and `close` the current block is that of one round.
export class Walk implements ImplicitlyCopyable {
    private readonly origin: Origin;
    private readonly round: ScopeId;
    private readonly loop: LoopId;
    private readonly source: SlotId;
    private readonly cursor: SlotId | null;
    readonly acquired: Child;
    readonly request: Point;
    readonly waiting: Pause | null;
    readonly exhausted: Point;

    private constructor(origin: Origin, frame: mut<Frame>, source: SlotId, cursor: SlotId | null, acquired: Child) {
        this.origin = origin;
        this.source = source;
        this.cursor = cursor;
        this.loop = frame.newLoop();
        const parent = frame.scope();
        this.round = frame.builder.scope(parent);
        this.acquired = acquired;
        this.request = frame.builder.point(new RequestPhase());
        const waits = frame.targets.kind(frame.builder.rows.slots.at(source).type).same(kindAsyncSequence);
        this.waiting = waits ? pause(frame.builder) : null;
        this.exhausted = frame.builder.point(new LeavePhase());
    }

    // Null if the work is refused, or if the path ends in the source.
    static open(
        frame: mut<Frame>,
        rows: TypedRows,
        node: NodeId,
        source: ExpressionId,
        bound: Bound | null,
    ): Walk | null {
        const stepped = bound === null;
        const outer = frame.loop();
        const parent = frame.scope();
        const scope = frame.builder.scope(parent);
        frame.begin(scope, outer);
        const row = rows.expressions.at(source);
        const origin = new Origin(row.node, roleWritten);
        const mode = stepped ? ownedPassing : readPassing;
        // A sequence contains no loans, so the temporaries of its expression end first.
        if (stepped) {
            frame.beginExpression();
        }
        if (is<CursorCalls>(bound)) {
            const call = rows.expressions.at(bound.iterate);
            frame.occurrences.expression(frame.builder, new Origin(call.node, roleWritten), call.type);
        }
        const value = granted(frame, rows, source, mode);
        if (frame.stopped()) {
            return null;
        }
        const kept = frame.builder.kept(row.type, mode, scope);
        let take: Point | null = null;
        if (is<CursorCalls>(bound)) {
            install(frame, origin, kept, value);
        } else if (value !== null) {
            take = frame.builder.point(new Acquire());
            const destination = frame.builder.place(kept);
            frame.emitAt(origin, new Write(destination, value, null), take);
        }
        if (stepped) {
            frame.endExpression(origin);
        }
        if (value === null) {
            const block = frame.end();
            frame.emit(new Origin(node, roleWritten), new Scope(scope, block), new ProofOnlyPhase());
            const input = frame.occurrences.child(frame.builder.point(new Acquire()));
            frame.occurrences.endStatement(frame.builder, new Evaluate<Child>(input));
            return null;
        }
        // All exits must end the cursor before the storage of a temporary source.
        let cursor: SlotId | null = null;
        if (is<CursorCalls>(bound)) {
            frame.beginExpression();
            const storage = frame.scope();
            const iterator = rows.expressions.at(bound.iterate);
            cursor = frame.builder.kept(iterator.type, ownedPassing, storage);
            frame.beginExpression();
            const initial = called(frame, rows, kept, bound.iterate, false);
            take = frame.builder.point(new Acquire());
            const destination = frame.builder.place(cursor);
            const site = new Origin(iterator.node, roleWritten);
            frame.emitAt(site, new Write(destination, initial, null), take);
            frame.endExpression(site);
        }
        if (take === null) {
            throw new Error("Missing traversal acquisition");
        }
        const acquired = frame.occurrences.child(take);
        const walk = new Walk(new Origin(node, roleWritten), frame, kept, cursor, acquired);
        const enclosing = frame.scope();
        frame.begin(enclosing, walk.loop);
        frame.begin(walk.round, walk.loop);
        return walk;
    }

    private leave(frame: mut<Frame>): Block {
        frame.arm();
        frame.emitAt(this.origin, new Leave(new BreakExit(this.loop)), this.exhausted);
        return frame.end();
    }

    // The next value of the sequence, in a temporary.
    step(frame: mut<Frame>, element: TypeId): SlotId {
        const end = this.leave(frame);
        const next = frame.temporary(element);
        const waits = frame.targets.kind(frame.builder.rows.slots.at(this.source).type).same(kindAsyncSequence);
        frame.emitAt(this.origin, new Advance(this.source, new Produce(next, waits), end), this.request);
        return next;
    }

    private advance(frame: mut<Frame>, rows: TypedRows, bound: CursorCalls): Taken | null {
        const cursor = this.cursor;
        if (cursor === null) {
            throw new Error("Missing cursor");
        }
        const row = rows.expressions.at(bound.next);
        const site = new Origin(row.node, roleWritten);
        frame.occurrences.expression(frame.builder, site, row.type);
        const scope = frame.scope();
        const next = frame.builder.loan(row.type, bound.lent ? readPassing : ownedPassing, scope);
        frame.beginExpression();
        const delivered = called(frame, rows, cursor, bound.next, true);
        const destination = frame.builder.place(next);
        frame.emitAt(site, new Write(destination, delivered, null), this.request);
        frame.endExpression(site);
        const result = through(frame, next);
        const logical = frame.targets.primitive(kindBoolean);
        const empty = frame.temporary(logical);
        const absence = frame.targets.primitive(kindAbsence);
        const arms = frame.builder.rows.pool.single(absence);
        frame.emit(this.origin, new Test(empty, result, arms, null, row.type), new ObservePhase());
        const end = this.leave(frame);
        const check = frame.builder.place(empty);
        const decision = frame.occurrences.decision();
        frame.emitAt(this.origin, new Choose(check, end, new Block(0, 0)), decision);
        if (frame.targets.kind(bound.item).same(kindUnion)) {
            return widen(frame, row, row.type, bound.item, next);
        }
        const arm = frame.builder.rows.steps.add(new ArmStep(bound.item));
        const value = extended(frame, result, arm, bound.item);
        if (bound.lent) {
            return read(frame, row.node, value, readPassing, new ProofOnlyPhase());
        }
        const item = frame.temporary(bound.item);
        frame.emit(new Origin(row.node, roleTemporary), new Move(item, value), new ProofOnlyPhase());
        return item;
    }

    // A built-in traversal owns its progress. Bind only the item of this round.
    item(frame: mut<Frame>, rows: TypedRows, action: Iteration): Point {
        const item = action.item;
        const bound = action.bound;
        const local = rows.locals.at(item);
        let value: Taken | null = null;
        if (bound === null) {
            value = this.step(frame, local.type);
        } else if (is<CursorCalls>(bound)) {
            value = this.advance(frame, rows, bound);
        } else {
            const kind = frame.targets.kind(bound);
            const end = this.leave(frame);
            const type = kind.same(kindString)
                ? frame.targets.primitive(kindChar)
                : frame.targets.primitive(kindUInt32);
            const next = frame.temporary(type);
            if (kind.same(kindString)) {
                frame.emitAt(this.origin, new Advance(this.source, new Scalar(next), end), this.request);
                value = next;
            } else {
                frame.emitAt(this.origin, new Advance(this.source, new Element(next), end), this.request);
                const list = through(frame, this.source);
                const step = frame.builder.rows.steps.add(new ElementStep(next, local.type, null));
                const element = extended(frame, list, step, local.type);
                value = read(frame, local.site, element, readPassing, new ProofOnlyPhase());
            }
        }
        frame.declare(item, local);
        const slot = frame.slot(item);
        return delivery(frame, new Origin(local.site, roleWritten), slot, value);
    }

    close(frame: mut<Frame>, protocol: owned<Protocol<Child>>, item: BindingRef, deliver: Point): void {
        const branch = frame.occurrences.branch();
        const onContinue = frame.builder.point(new Resume());
        const round = frame.end();
        frame.emit(this.origin, new Scope(this.round, round), new ProofOnlyPhase());
        const body = frame.end();
        const step = new Block(0, 0);
        frame.emit(this.origin, new Repeat(this.loop, body, step), new ProofOnlyPhase());
        if (this.cursor !== null) {
            frame.endExpression(this.origin);
        }
        const scope = frame.scope();
        const block = frame.end();
        frame.emit(this.origin, new Scope(scope, block), new ProofOnlyPhase());
        const onBreak = frame.builder.point(new Close());
        const traversal = new Traversal<Child, Pause, Point>(
            this.acquired,
            move(protocol),
            this.waiting,
            new TraversalBounds<Point>(
                this.request,
                item,
                deliver,
                this.exhausted,
                new LoopControl(branch, onContinue, onBreak),
            ),
            null,
        );
        frame.occurrences.endStatement(frame.builder, move(traversal));
    }
}

function delivery(frame: mut<Frame>, origin: Origin, slot: SlotId, value: Taken | null): Point {
    const deliver = frame.builder.point(new Deliver());
    if (value !== null) {
        const target = frame.builder.place(slot);
        frame.emitAt(origin, new Write(target, value, null), deliver);
    }
    return deliver;
}

// The caller installs the result before ending the receiver loan. The iterable
// already has an expression. Each advance reads the retained cursor itself.
function called(frame: mut<Frame>, rows: TypedRows, receiver: SlotId, id: ExpressionId, advance: boolean): SlotId {
    const row = rows.expressions.at(id);
    const call = row.meaning;
    if (!is<DirectCall>(call)) {
        throw new Error("Expected a cursor method");
    }
    const mode = call.target.header.receiver;
    if (mode === null) {
        throw new Error("Missing cursor receiver");
    }
    const access = frame.targets.resultAccess(call.target);
    if (mode.mutable()) {
        const type = frame.builder.rows.slots.at(receiver).type;
        frame.occurrences.expression(frame.builder, new Origin(row.node, roleWritten), type);
    }
    const place = through(frame, receiver);
    const input = read(frame, row.node, place, mode, mode.mutable() ? new Acquire() : new ProofOnlyPhase());
    if (mode.mutable()) {
        const root = new Read(frame.builder.binding(receiver), frame.builder.acquisition(null));
        frame.occurrences.endExpression(frame.builder, root, mode, null);
    }
    const argument = frame.builder.rows.taken.add(input);
    const run = frame.builder.rows.pool.single(argument);
    const answer = directed(frame, row, call, run);
    const result = answer.result;
    if (result === null) {
        throw new Error("Missing cursor method result");
    }
    const kind = answer.expression(frame, 1, true);
    const decision = advance ? frame.builder.decision() : null;
    frame.occurrences.endExpression(frame.builder, move(kind), access, decision);
    return result;
}

// Each item of the other sequence goes on to whoever asks this one.
export function relay(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Relaying): void {
    const walk = Walk.open(frame, rows, node, action.source, null);
    if (walk === null) {
        return;
    }
    const origin = new Origin(node, roleWritten);
    const next = walk.step(frame, action.element);
    const declaration = new LocalDeclaration(null, frame.scope(), false, frame.occurrences.enclosing());
    const item = frame.builder.local(action.element, ownedPassing, declaration);
    const binding = frame.builder.binding(item);
    const deliver = delivery(frame, origin, item, next);

    frame.occurrences.statement(frame.builder, origin);
    frame.beginExpression();
    frame.occurrences.expression(frame.builder, origin, action.element);
    const place = frame.builder.place(item);
    const value = action.copy ? copied(frame, node, place).slot : explicit(frame, node, place, true);
    const use = new Read(binding, frame.builder.acquisition(null));
    frame.occurrences.endExpression(frame.builder, use, ownedPassing, null);
    const transfer = frame.builder.point(new Acquire());
    const child = frame.occurrences.child(transfer);
    const held = frame.endOperand(origin, transfer, value);
    if (held === null) {
        throw new Error("Missing acquired offer");
    }
    const waiting = pause(frame.builder);
    frame.emitAt(origin, new Yield(held), waiting.suspend);
    frame.occurrences.endStatement(frame.builder, new Offer<Child, Pause>(child, transfer, waiting));
    walk.close(frame, new Producer(), binding, deliver);
}
