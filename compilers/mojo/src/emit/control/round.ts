import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import { Advance, type Loop, Produce, type Yield } from "@core/operations/control";
import type { LoopId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import type { Slot, SlotId } from "@core/storage/slot";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, popRow, rowCount } from "@platform/list";
import { Borrow } from "@core/operations/transfer";
import { ElementStep } from "@core/storage/place";
import { encodePosition, forwardPosition } from "../values/position.js";
import { returnedPosition } from "../../selection/paths.js";
import { slotValue } from "../values/place.js";
import { constantValue } from "../values/constant.js";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure, runtimeWalk } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool, intrinsicOptional, intrinsicUInt32 } from "../../tree/intrinsic.js";
import type { Expression } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIsNot } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import {
    Assign,
    Capturing,
    Evaluate,
    Handler,
    If,
    jumpContinue,
    Protect,
    Raise,
    Return,
    type Statement,
    Variable,
    While,
} from "../../tree/statement.js";
import { conventionOwn, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke2,
    invoke3,
    member,
    method0,
    method1,
    reference,
    take,
    truth,
    typeValue,
} from "../frame/expression.js";
import { Delivery, type Frame, heldAs, Result, type Stop } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { infallible } from "../releases/handler.js";
import { movedOut } from "../slots/moved.js";
import { give, resultValue, taken, whole } from "../slots/operand.js";
import type { Variables } from "../slots/variable.js";
import { contentType, frameArgument, frameParameter, storeType } from "../types/typing.js";
import { negated } from "./control.js";
import { roundOf } from "./finalizer.js";
import type { Jumps } from "./jump.js";
import type { Scopes } from "./scope.js";
import { finishObject } from "../slots/store.js";
import { conclude, leaveClosed } from "./suspend.js";

// Yield in a consuming entry. Only the stop bit crosses this boundary.
// A pending finalizer has the same close continuation as in a request.
export function offer(
    frame: mut<Frame>,
    source: Source,
    scopes: mut<Scopes>,
    jumps: mut<Jumps>,
    operation: Yield,
): void {
    const visit = frame.visitor;
    if (visit === null) {
        throw new Error("Expected a consumer at Yield");
    }
    const item = taken(frame, source, operation.value);
    const loop = frame.loop;
    const stopped = frame.stop;
    if (loop === null || stopped === null) {
        throw new Error("Missing consuming entry inputs");
    }
    const call = invoke2(frame.link.tree, visit, loop, item);
    const stop = negated(frame.link.tree, call);
    frame.enter();
    const yes = truth(frame.link.tree, true);
    changed(frame, stopped, yes);
    closeOffer(frame, scopes, jumps, stop);
}

function closeOffer(frame: mut<Frame>, scopes: mut<Scopes>, jumps: mut<Jumps>, stop: ExpressionId): void {
    const starts = scopes.suspensions(frame.current);
    const guard = scopes.closed(frame, starts);
    if (guard === null) {
        leaveClosed(frame);
    } else {
        jumps.out(frame, roundOf(guard.protect));
    }
    const closing = frame.leave();
    const block = frame.link.tree.block(closing);
    frame.statement(new If(stop, block, null));
}

// The maker, loop and running bit are answers about this body. A
// containment or a single selected producer is not a traversal proof.
export class Walk {
    readonly id: OperationId;
    readonly source: SlotId;
    readonly value: SlotId;
    readonly maker: uint32 | null;
    readonly relay: OperationId | null;

    constructor(id: OperationId, source: SlotId, value: SlotId, maker: uint32 | null, relay: OperationId | null) {
        this.id = id;
        this.source = source;
        this.value = value;
        this.maker = maker;
        this.relay = relay;
    }
}

export function walkOf(frame: Frame, source: Source, id: OperationId): Walk | null {
    if (!source.layout.frames.walk(source.body, id, source.running) || source.needsRequests(id)) {
        return null;
    }
    const request = source.code.request(id);
    if (request === null) {
        throw new Error("Missing traversal request");
    }
    const op = source.code.body.row(request).operation;
    if (!is<Advance>(op) || !is<Produce>(op.item)) {
        throw new Error("Missing synchronous producer");
    }
    const body = frame.link.names.frames.rounds.direct(source.body, id, source.running);
    const relay = source.running ? source.layout.frames.relay(source.body, id) : null;
    return new Walk(request, op.source, op.item.value, body, relay);
}

function local(frame: mut<Frame>, text: string, type: Id<Type>, value: ExpressionId): ExpressionId {
    const name = frame.link.tree.bindings.add(new Binding(text));
    frame.statement(new Variable(name, type, value));
    return reference(frame.link.tree, name);
}

function pending(frame: mut<Frame>, name: string): ExpressionId {
    const failure = frame.link.runtimeType(runtimeFailure);
    const type = frame.link.typeOf1(intrinsicOptional, failure);
    const none = frame.link.tree.expressions.add(absent);
    return local(frame, name, type, none);
}

// One owned parameter per visit. Even on a noncopyable element there is
// no item slot in the producer, nor a reconstruction of its handle.
function argument(frame: mut<Frame>, source: Source, walk: Walk, inputs: mut<IdList<Parameter>>): ExpressionId {
    const row = source.slot(walk.value);
    const type = contentType(frame.link, row.type, row.content);
    const name = frame.link.tree.bindings.add(new Binding("item"));
    inputs.append(frame.link.tree.parameters.add(new Parameter(conventionOwn, name, type)));
    const value = reference(frame.link.tree, name);
    return movedOut(frame.link, row.type, value);
}

export function delivered(frame: mut<Frame>, source: Source, variables: Variables, operation: Advance): boolean {
    const delivery = frame.delivery;
    if (delivery === null || !operation.source.same(delivery.owner)) {
        return false;
    }
    if (!is<Produce>(operation.item)) {
        throw new Error("Expected a delivered item");
    }
    give(frame, source, variables, operation.item.value, new Result(delivery.item, false));
    return true;
}

export function again(frame: mut<Frame>, loop: LoopId): Statement {
    const delivery = frame.delivery;
    if (delivery === null || !delivery.loop.same(loop)) {
        return jumpContinue;
    }
    return new Return(truth(frame.link.tree, true));
}

function number(frame: mut<Frame>, text: string): ExpressionId {
    const type = frame.link.plain(intrinsicUInt32);
    const zero = integer(frame.link.tree, 0);
    return local(frame, text, type, zero);
}

function condition(frame: mut<Frame>, name: ExpressionId, value: uint32): ExpressionId {
    const number = integer(frame.link.tree, value);
    return binary(frame.link.tree, operatorEqual, name, number);
}

function changed(frame: mut<Frame>, place: ExpressionId, value: ExpressionId): void {
    frame.statement(new Assign(place, value));
}

// A local typed function can raise only into its wrapper. Record a
// consumer failure here and return the same stop bit as an ordinary exit.
function wrapper(frame: mut<Frame>, source: Source, walk: Walk, work: Id<Binding>, round: Round): ExpressionId {
    let inputs = new IdList<Parameter>();
    const loan = frame.link.layout.releaseLooped(source.slot(walk.source).type);
    const loop = frameParameter(frame.link, inputs, loan);
    const item = argument(frame, source, walk, inputs);
    const fn = reference(frame.link.tree, work);
    const call = invoke2(frame.link.tree, fn, loop, item);
    const error = frame.link.tree.bindings.add(new Binding("failure"));
    frame.enter();
    const result = frame.link.plain(intrinsicBool);
    frame.enter();
    frame.statement(new Return(call));
    const body = frame.leave();
    frame.enter();
    const value = reference(frame.link.tree, error);
    const moved = take(frame.link.tree, value);
    changed(frame, round.error, moved);
    const no = truth(frame.link.tree, false);
    frame.statement(new Return(no));
    const caught = frame.leave();
    const handler = new Handler(error, frame.link.tree.block(caught));
    const block = frame.link.tree.block(body);
    frame.statement(new Protect(block, handler, null));
    const code = frame.leave();
    const visit = frame.link.tree.bindings.add(new Binding(concat("visit_", decimal(walk.id.position))));
    const reads = new IdList<Binding>();
    const run = frame.link.tree.parameters.run(inputs);
    const routine = new Routine(run, new Outcome(result, null), frame.link.tree.block(code), false, null);
    const captures = frame.link.tree.bindings.run(reads);
    frame.statement(new Capturing(visit, routine, captures));
    return reference(frame.link.tree, visit);
}

class Boundary {
    readonly closed: ExpressionId;
    readonly stopped: ExpressionId;

    constructor(frame: mut<Frame>, walk: Walk) {
        this.closed = pending(frame, "close_error");
        frame.bindEnd(walk.source, this.closed);
        frame.enter();
        const stop = frame.stop;
        if (walk.relay !== null && stop !== null) {
            this.stopped = stop;
        } else {
            const type = frame.link.plain(intrinsicBool);
            const no = truth(frame.link.tree, false);
            this.stopped = local(frame, "stopped", type, no);
        }
    }
}

// A relay already has the visitor of the caller. Do not wrap it again.
function callRun(frame: mut<Frame>, source: Source, walk: Walk, round: Boundary, visit: ExpressionId): ExpressionId {
    const sequence = whole(frame, source, walk.source);
    const loan = frame.link.layout.releaseLooped(source.slot(walk.source).type);
    const loop = frameArgument(frame.link, frame.loop, loan);
    const maker = walk.maker;
    if (maker === null && walk.relay !== null) {
        const consume = member(frame.link.tree, sequence, "consume");
        return invoke3(frame.link.tree, consume, loop, visit, round.stopped);
    }
    const binding = maker === null ? frame.link.runtime(runtimeWalk) : frame.link.run(maker);
    const producer = reference(frame.link.tree, binding);
    let args = new IdList<Expression>();
    args.append(maker === null ? sequence : method0(frame.link.tree, sequence, "leave"));
    args.append(loop);
    args.append(visit);
    args.append(round.stopped);
    return invoke(frame.link.tree, producer, args);
}

// Failure before a stop is a failed Advance. Failure while closing belongs
// to the checked RunEnd. It can displace a pending error or return.
function invokeProducer(frame: mut<Frame>, source: Source, walk: Walk, round: Boundary, visit: ExpressionId): void {
    const call = callRun(frame, source, walk, round, visit);
    frame.enter();
    frame.statement(new Evaluate(call, true));
    const body = frame.leave();
    const error = frame.link.tree.bindings.add(new Binding("failure"));
    const ref = reference(frame.link.tree, error);
    frame.enter();
    frame.enter();
    const failed = take(frame.link.tree, ref);
    frame.statement(new Raise(failed));
    const before = frame.leave();
    const delivery = negated(frame.link.tree, round.stopped);
    const early = frame.link.tree.block(before);
    frame.statement(new If(delivery, early, null));
    const saved = take(frame.link.tree, ref);
    changed(frame, round.closed, saved);
    const caught = frame.leave();
    const handler = new Handler(error, frame.link.tree.block(caught));
    const block = frame.link.tree.block(body);
    const run = new Protect(block, handler, null);
    if (source.fails(walk.id)) {
        return frame.statement(run);
    }
    let inside = new IdList<Statement>();
    inside.append(frame.link.tree.addStatement(run));
    infallible(frame, inside);
}

// The checked relay has no work between Advance and Yield. The very
// same visitor and stop flag travel through recursion without new types.
export function relay(
    frame: mut<Frame>,
    source: Source,
    scopes: mut<Scopes>,
    jumps: mut<Jumps>,
    walk: Walk,
): ExpressionId {
    const visit = frame.visitor;
    const offer = walk.relay;
    if (visit === null || offer === null) {
        throw new Error("Missing relay inputs");
    }
    const round = new Boundary(frame, walk);
    frame.current = walk.id;
    scopes.before(frame, walk.id);
    invokeProducer(frame, source, walk, round, visit);
    scopes.close(frame);
    frame.current = offer;
    scopes.before(frame, offer);
    frame.enter();
    closeOffer(frame, scopes, jumps, round.stopped);
    scopes.close(frame);
    return round.stopped;
}

// Only the checked action id identifies equal work. Each saved tail
// runs once, even when several departures selected it.
function tails(frame: mut<Frame>, first: uint32): List<Stop> {
    let pending = createList<Stop>();
    let seen = new PairIndex();
    while (rowCount(frame.stops) > first) {
        const stop = popRow(frame.stops);
        const index = seen.insert(stop.action.position, 0, rowCount(pending));
        if (index === null) {
            appendRow(pending, stop);
        } else if (stop.failing) {
            let shared = editRow(pending, index);
            shared.failing = true;
        }
    }
    return move(pending);
}

export class Round {
    readonly error: ExpressionId;
    readonly boundary: Boundary;
    readonly outer: Delivery | null;
    readonly loop: ExpressionId | null;
    readonly actions: uint32;
    readonly inputs: IdList<Parameter>;

    constructor(frame: mut<Frame>, source: Source, walk: Walk, loop: Loop) {
        this.outer = frame.delivery;
        this.loop = frame.loop;
        this.actions = rowCount(frame.stops);
        this.boundary = new Boundary(frame, walk);
        this.error = pending(frame, "body_error");
        const route = number(frame, "route");
        const exit = number(frame, "leaving");
        let inputs = new IdList<Parameter>();
        const loan = frame.link.layout.releaseLooped(source.slot(walk.source).type);
        const executor = frameParameter(frame.link, inputs, loan);
        if (loan) {
            frame.loop = executor;
        }
        const item = argument(frame, source, walk, inputs);
        this.inputs = move(inputs);
        frame.delivery = new Delivery(loop.mark, walk.source, item, route, exit);
        frame.enter();
    }

    finish(frame: mut<Frame>, source: Source, scopes: mut<Scopes>, walk: Walk): Delivery {
        const delivery = frame.delivery;
        if (delivery === null) {
            throw new Error("Missing callback");
        }
        const yes = truth(frame.link.tree, true);
        frame.statement(new Return(yes));
        const inside = frame.leave();
        frame.delivery = this.outer;
        frame.loop = this.loop;
        frame.enter();
        const iteration = frame.link.tree.block(inside);
        frame.statement(new While(null, iteration));
        const no = truth(frame.link.tree, false);
        frame.statement(new Return(no));
        const content = frame.leave();
        const binding = frame.link.tree.bindings.add(new Binding(concat("body_", decimal(walk.id.position))));
        const result = frame.link.plain(intrinsicBool);
        const failure = frame.link.runtimeType(runtimeFailure);
        const parameters = frame.link.tree.parameters.run(this.inputs);
        const block = frame.link.tree.block(content);
        const work = new Routine(parameters, new Outcome(result, failure), block, false, null);
        const reads = frame.link.tree.bindings.run(frame.reads);
        frame.statement(new Capturing(binding, work, reads));
        const visit = wrapper(frame, source, walk, binding, this);
        frame.current = walk.id;
        scopes.before(frame, walk.id);
        invokeProducer(frame, source, walk, this.boundary, visit);
        scopes.close(frame);
        let pending = tails(frame, this.actions);
        let fails = false;
        while (rowCount(pending) !== 0) {
            const stop = popRow(pending);
            if (stop.failing) {
                fails = true;
            }
            const id = stop.action;
            const at = condition(frame, delivery.route, id.position + 1);
            frame.enter();
            scopes.actions(frame, id, null, null, stop.failing);
            const path = frame.leave();
            const after = frame.link.tree.block(path);
            frame.statement(new If(at, after, null));
        }
        if (fails) {
            propagate(frame, source, scopes, this.error);
        }
        return delivery;
    }
}

function propagate(frame: mut<Frame>, source: Source, scopes: Scopes, error: ExpressionId): void {
    frame.enter();
    const original = method0(frame.link.tree, error, "take");
    frame.statement(new Raise(original));
    const path = frame.leave();
    const none = frame.link.tree.expressions.add(absent);
    const failed = binary(frame.link.tree, operatorIsNot, error, none);
    const body = frame.link.tree.block(path);
    const check = new If(failed, body, null);
    if (
        source.layout.selected.failures.body(source.body) ||
        scopes.protectedBody() ||
        frame.suspends() ||
        frame.delivery !== null ||
        source.running
    ) {
        return frame.statement(check);
    }
    let inside = new IdList<Statement>();
    inside.append(frame.link.tree.addStatement(check));
    infallible(frame, inside);
}

// A return across the callback transfers its value to storage in the
// caller. Lose on a failed close must see that very same value.
function saveReturn(frame: mut<Frame>, source: Source, value: ExpressionId | null, result: SlotId | null): void {
    let current = frame.delivery;
    if (current === null) {
        throw new Error("Missing a round for return");
    }
    if (result !== null && value !== null) {
        const row = source.slot(result);
        const held = heldAs(frame.link, row.type, row.content);
        const previous = current.result;
        let saved = previous === null ? null : frame.space(previous);
        if (saved === null) {
            const type = contentType(frame.link, row.type, row.content);
            const cell = storeType(frame.link, type, false);
            const callee = typeValue(frame.link.tree, cell);
            const empty = invoke0(frame.link.tree, callee);
            saved = frame.enclosing("returned", cell, empty);
        }
        const fill = method1(frame.link.tree, saved, "fill", value);
        frame.statement(new Evaluate(fill, true));
        frame.bindSpace(result, saved, held, false);
        current.result = result;
    }
    current.returns = true;
    frame.delivery = current;
    const code = integer(frame.link.tree, 1);
    changed(frame, current.leaving, code);
    const no = truth(frame.link.tree, false);
    frame.statement(new Return(no));
}

function complete(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    value: ExpressionId | null,
    result: SlotId | null,
): void {
    if (frame.delivery !== null) {
        return saveReturn(frame, source, value, result);
    }
    if (source.running) {
        return frame.statement(new Return(null));
    }
    if (frame.suspends()) {
        return conclude(frame, source, value);
    }
    if (result === null || source.object !== null) {
        if (finishObject(frame, source)) {
            return;
        }
        const root = source.code.body.root;
        const end = source.code.body.operation(root, root.count - 1).same(id);
        if (!end) {
            frame.statement(new Return(null));
        }
        return;
    }
    frame.statement(new Return(value));
}

export function leaveBody(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    id: OperationId,
    result: SlotId | null,
): void {
    if (source.returnsPosition && result !== null) {
        const path = returnedPosition(source.layout.selected, source.body, source.code, id);
        if (path === null) {
            throw new Error("A position return without its granting borrow");
        }
        if (path.forward === null && variables.returned(result)) {
            frame.pop();
        }
        const from = source.code.body.row(path.grant).operation;
        const callee = path.callee;
        if (path.forward !== null && callee !== null) {
            const value = slotValue(frame, source, path.forward);
            const forwarded = forwardPosition(frame.link, source.body, id, callee.position, value);
            return complete(frame, source, id, forwarded, result);
        }
        if (!is<Borrow>(from)) {
            throw new Error("Missing producer of a saved position");
        }
        const paths = frame.link.names.elements.positions.returns.paths(source.body);
        const number = frame.link.names.elements.positions.returns.tag(source.body, id, 0);
        const tag = integer(frame.link.tree, number);
        const steps = source.code.body.place(from.place).steps;
        let keys = new IdList<Expression>();
        for (let i: uint32 = 1; i < steps.count; i += 1) {
            const step = source.code.body.step(source.code.body.at(steps, i));
            if (!is<ElementStep>(step)) {
                continue;
            }
            const index = step.index;
            keys.append(
                is<Id<Slot>>(index)
                    ? slotValue(frame, source, index)
                    : constantValue(frame.link, source.program, index),
            );
        }
        const saved = encodePosition(frame.link, paths, tag, keys);
        return complete(frame, source, id, saved, result);
    }
    const value = result === null || source.object !== null ? null : resultValue(frame, source, variables, result);
    complete(frame, source, id, value, result);
}

export function resumeExit(frame: mut<Frame>, source: Source, walk: Walk, delivery: Delivery): void {
    if (delivery.returns) {
        frame.enter();
        const result = delivery.result;
        const space = result === null ? null : frame.space(result);
        const value = space === null ? null : method0(frame.link.tree, space, "take");
        complete(frame, source, walk.id, value, result);
        const inside = frame.leave();
        const block = frame.link.tree.block(inside);
        const test = condition(frame, delivery.leaving, 1);
        frame.statement(new If(test, block, null));
    }
    if (delivery.closes) {
        frame.enter();
        leaveClosed(frame);
        const inside = frame.leave();
        const block = frame.link.tree.block(inside);
        const test = condition(frame, delivery.leaving, 2);
        frame.statement(new If(test, block, null));
    }
}
