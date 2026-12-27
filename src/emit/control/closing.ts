import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { asyncSequenceForm } from "@core/bodies/function";
import { BreakExit, ContinueExit, Leave, Loop, Protect, Scope, Start, Yield } from "@core/operations/control";
import { Possible, type StartId, Suspend } from "@core/bodies/release";
import { type LoopId, rootScope } from "@core/storage/marks";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { Assign, YieldValue } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Caught, Evaluate, If, Protect as Guarded, Raise, type Statement, Variable } from "../../tree/statement.js";
import type { Block } from "../../tree/block.js";
import { actions } from "../releases/tails.js";
import type { Routes } from "../releases/routes.js";
import type { Projection } from "@program/targets/control/releases";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Outline } from "@program/rows/outline";
import type { Source } from "../frame/source.js";

// Closing a generator runs its `finally` blocks. An error in one of them would be caught by a `catch` further out, but
// a body that is closed cannot go on. The handlers that such an error can reach pass it on.
export class Closing {
    // The handlers, by their `Protect`, and the operations that wait inside them.
    private handlers: Uint32Vector;
    private waits: Uint32Vector;
    private needed: boolean;
    // The loops that a finalizer can leave, and those with which it can go on.
    private left: Uint32Vector;
    private continued: Uint32Vector;
    // A variable that is true while the body waits, and stays true if it is closed.
    private closing: Id<Binding> | null;

    constructor(source: Source, outline: Outline, projection: Projection) {
        const code: borrow<Verified> = source.code;
        const allOperations = code.body.operationCount();
        this.handlers = zeros(allOperations);
        this.waits = zeros(allOperations);
        this.needed = false;
        this.left = zeros(code.body.loopCount());
        this.continued = zeros(code.body.loopCount());
        this.closing = null;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (is<Yield>(operation)) this.outward(code, outline, projection, id);
        }
        if (this.needed) this.transfers(code, outline);
    }

    // A finalizer that runs because of the closing can leave to a loop outside of it. That ends the closing.
    private transfers(this: mut<Closing>, code: Verified, outline: Outline): void {
        const allOperations = code.body.operationCount();
        let finalizers = zeros(allOperations);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (this.waits.at(id.position) !== 0) findFinalizers(code, outline, id, finalizers);
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (!is<Leave>(operation)) continue;
            const exit = operation.exit;
            if (is<BreakExit>(exit) && crosses(code, outline, finalizers, id, exit.loop)) this.left.replace(exit.loop.position, 1);
            if (is<ContinueExit>(exit) && crosses(code, outline, finalizers, id, exit.loop)) this.continued.replace(exit.loop.position, 1);
        }
    }

    // Goes from the suspension to the root. What ends on the way can fail from the first such release or finalizer on.
    private outward(this: mut<Closing>, code: Verified, outline: Outline, projection: Projection, wait: OperationId): void {
        let fails = false;
        let block = outline.spot(wait).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            const operation = code.body.row(owner).operation;
            if (is<Scope>(operation) && closeThrows(code, projection, wait, operation)) fails = true;
            if (is<Protect>(operation)) {
                if (fails && operation.handler !== null && block === outline.inside(owner)) {
                    this.handlers.replace(owner.position, 1);
                    this.waits.replace(wait.position, 1);
                    this.needed = true;
                }
                if (operation.finalizer !== null) fails = true;
            }
            block = outline.spot(owner).block;
        }
    }

    declare(this: mut<Closing>, frame: mut<Frame>): void {
        if (!this.needed) return;
        const binding = frame.link.tree.bindings.add(new Binding("closing"));
        const value = frame.link.tree.expressions.add(new TruthLiteral(false));
        frame.statement(new Variable(binding, value));
        this.closing = binding;
    }

    private set(frame: mut<Frame>, value: boolean): void {
        const row = this.assignment(frame, value);
        frame.include(row);
    }

    private assignment(frame: mut<Frame>, value: boolean): Id<Statement> {
        const binding = this.closing;
        if (binding === null) throw new Error("The body has no such variable");
        const target = reference(frame.link.tree, binding);
        const next = frame.link.tree.expressions.add(new TruthLiteral(value));
        const row = frame.link.tree.expressions.add(new Assign(target, next));
        return frame.link.tree.addStatement(new Evaluate(row));
    }

    // After the loop, and before its step.
    afterLoop(frame: mut<Frame>, loop: LoopId): void { if (this.closing !== null && this.left.at(loop.position) !== 0) this.set(frame, false); }
    beforeStep(frame: mut<Frame>, loop: LoopId): void { if (this.closing !== null && this.continued.at(loop.position) !== 0) this.set(frame, false); }

    // Whether the operation has to say that it waits.
    marks(wait: OperationId): boolean { return this.waits.at(wait.position) !== 0; }

    // Only return bypasses both the next statement and the local catch.
    // An injected throw must reach the ordinary handler, even if the
    // intervening finalizer replaces it with a different error.
    give(frame: mut<Frame>, value: ExpressionId): void {
        this.set(frame, true);
        const row = frame.link.tree.expressions.add(new YieldValue(value));
        const inside = one(frame, new Evaluate(row));
        const body = frame.link.tree.block(inside);
        const caught = frame.link.tree.bindings.add(new Binding("injected"));
        const error = reference(frame.link.tree, caught);
        let handler = new IdList<Statement>();
        handler.append(this.assignment(frame, false));
        handler.append(frame.link.tree.addStatement(new Raise(error)));
        const block = frame.link.tree.block(handler);
        frame.statement(new Guarded(body, new Caught(caught, block, null)));
        this.set(frame, false);
    }

    // The first statement of a handler: if (closing) throw error;
    pass(frame: mut<Frame>, protect: OperationId, error: Id<Binding>): void {
        const binding = this.closing;
        if (binding === null || this.handlers.at(protect.position) === 0) return;
        const test = reference(frame.link.tree, binding);
        const thrown = reference(frame.link.tree, error);
        const inside = one(frame, new Raise(thrown));
        const block = frame.link.tree.block(inside);
        frame.statement(new If(test, block, null));
    }
}

// Marks each `Protect` whose finalizer runs when the body is closed at this operation.
function findFinalizers(code: Verified, outline: Outline, wait: OperationId, finalizers: mut<Uint32Vector>): void {
    let block = outline.spot(wait).block;
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        const operation = code.body.row(owner).operation;
        if (is<Protect>(operation) && operation.finalizer !== null && !outline.last(block)) finalizers.replace(owner.position, 1);
        block = outline.spot(owner).block;
    }
}

// Whether the way from the operation to the loop goes out of such a finalizer.
function crosses(code: Verified, outline: Outline, finalizers: Uint32Vector, id: OperationId, loop: LoopId): boolean {
    let block = outline.spot(id).block;
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        const operation = code.body.row(owner).operation;
        if (is<Loop>(operation) && operation.mark.same(loop)) return false;
        if (finalizers.at(owner.position) !== 0 && outline.last(block)) return true;
        block = outline.spot(owner).block;
    }
    return false;
}

function one(frame: mut<Frame>, statement: Statement): IdList<Statement> {
    let result = new IdList<Statement>();
    result.append(frame.link.tree.addStatement(statement));
    return move(result);
}

// Whether a release of the scope can fail when the body is closed at this operation.
function closeThrows(code: Verified, projection: Projection, wait: OperationId, scope: Scope): boolean {
    const starts = code.starts(wait);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (!is<Suspend>(code.start(start).site) || !is<Possible>(code.answer(start))) continue;
        const exits = code.exits(code.frame(start).close);
        for (let j: uint32 = 0; j < exits.count; j += 1) {
            const exit = code.exit(code.at(exits, j));
            if (!exit.scope.same(scope.mark)) continue;
            for (let at = exit.first; at !== null; at = code.action(at).then) {
                if (exit.after !== null && at.same(exit.after)) break;
                if (projection.fails(at)) return true;
            }
        }
    }
    return false;
}

// The close of Start is the only way out before the first request.
export function initialClose(code: Verified, id: OperationId): StartId | null {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (is<Suspend>(code.start(start).site) && is<Possible>(code.answer(start))) return code.frame(start).close;
    }
    return null;
}

export function unopened(frame: mut<Frame>, routes: Routes): Block | null {
    const source: borrow<Source> = routes.flags.source;
    if (!source.form.same(asyncSequenceForm)) return null;
    const code: borrow<Verified> = source.code;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (!is<Start>(code.body.row(id).operation)) continue;
        const start = initialClose(code, id);
        if (start === null || !routes.flags.projection.matters(start)) return null;
        const answer = code.answer(start);
        if (!is<Possible>(answer)) return null;
        const route = code.route(answer.route);
        frame.enter();
        routes.flags.declare(frame, rootScope());
        routes.flags.apply(frame, start);
        const work = actions(frame, routes, route.first, null, route.reason);
        for (let i: uint32 = 0; i < work.count(); i += 1) frame.include(work.at(i));
        const end = frame.leave();
        if (work.count() === 0) return null;
        return frame.link.tree.block(end);
    }
    return null;
}
