import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { BreakExit, ContinueExit, Leave, Loop, Protect, Scope, Yield } from "@core/operations/control";
import { wayClosed } from "@core/bodies/edge";
import type { LoopId } from "@core/storage/marks";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { Verified } from "@core/bodies/verified";
import { type borrow, Error, is, move, type mut } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { Assign, YieldValue } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Evaluate, If, Raise, type Statement, Variable } from "../../tree/statement.js";
import type { Exits } from "@program/targets/exits";
import { type ExpressionId, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Outline } from "@program/rows/outline";
import type { Releases } from "@program/targets/releases";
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

    constructor(source: Source, outline: Outline, exits: Exits) {
        const code: borrow<Verified> = source.code;
        const allOperations = code.body.rows.operations.count();
        this.handlers = zeros(allOperations);
        this.waits = zeros(allOperations);
        this.needed = false;
        this.left = zeros(code.body.rows.loops.count());
        this.continued = zeros(code.body.rows.loops.count());
        this.closing = null;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.rows.operations.at(id).operation;
            if (!source.form.waits && is<Yield>(operation)) this.outward(code, source.releases, outline, exits, id);
        }
        if (this.needed) this.transfers(code, outline);
    }

    // A finalizer that runs because of the closing can leave to a loop outside of it. That ends the closing.
    private transfers(this: mut<Closing>, code: Verified, outline: Outline): void {
        const allOperations = code.body.rows.operations.count();
        let finalizers = zeros(allOperations);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (this.waits.at(id.position) !== 0) findFinalizers(code, outline, id, finalizers);
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.rows.operations.at(id).operation;
            if (!is<Leave>(operation)) continue;
            const exit = operation.exit;
            if (is<BreakExit>(exit) && crosses(code, outline, finalizers, id, exit.loop)) this.left.replace(exit.loop.position, 1);
            if (is<ContinueExit>(exit) && crosses(code, outline, finalizers, id, exit.loop)) this.continued.replace(exit.loop.position, 1);
        }
    }

    // Goes from the suspension to the root. What ends on the way can fail from the first such release or finalizer on.
    private outward(this: mut<Closing>, code: Verified, releases: Releases, outline: Outline, exits: Exits, wait: OperationId): void {
        let fails = false;
        let block = outline.spot(wait).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            const operation = code.body.rows.operations.at(owner).operation;
            if (is<Scope>(operation) && closeThrows(code, releases, exits, wait, operation)) fails = true;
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

    // Nobody can make a `yield` of a sequence fail.
    give(frame: mut<Frame>, value: ExpressionId): void {
        this.set(frame, true);
        const row = frame.link.tree.expressions.add(new YieldValue(value));
        frame.statement(new Evaluate(row));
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
        const operation = code.body.rows.operations.at(owner).operation;
        if (is<Protect>(operation) && operation.finalizer !== null && !outline.last(block)) finalizers.replace(owner.position, 1);
        block = outline.spot(owner).block;
    }
}

// Whether the way from the operation to the loop goes out of such a finalizer.
function crosses(code: Verified, outline: Outline, finalizers: Uint32Vector, id: OperationId, loop: LoopId): boolean {
    let block = outline.spot(id).block;
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        const operation = code.body.rows.operations.at(owner).operation;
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
function closeThrows(code: Verified, releases: Releases, exits: Exits, wait: OperationId, scope: Scope): boolean {
    let next = exits.first(wait);
    while (next !== null) {
        const exit = code.facts.exits.at(next);
        next = exits.after(next);
        if (exit.scope.same(scope.mark) && exit.edge.way.same(wayClosed) && releases.throws(releases.of(exit.releases))) return true;
    }
    return false;
}
