import type { Block } from "../../core/storage/block.js";
import { BreakExit, Choose, ContinueExit, Leave, Loop, type Protect, ReturnExit, Scope,
    ThrowExit } from "../../core/operations/control.js";
import { Edge, wayFailed, wayLeft, wayNo, wayReleased, wayCompleted, wayYes } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import { rootScope, type ScopeId } from "../../core/storage/marks.js";
import type { Verified } from "../../core/bodies/verified.js";
import { after, afterLoop, afterRelease, Cursor, enterBody, exitOf, last, loopBody, loopStep, type LoopNext,
    propagate } from "../../core/bodies/walk.js";
import { Error, is, type mut } from "../../platform/core.js";
import type { Fault } from "../../types/domains/operators.js";
import type { Account } from "../state/account.js";
import { Breaking, Calling, Departure, Draining, Failing, Hooked, InBody, InChoice, InFinalizer, InHandler, InLoop,
    InScope, Installing, Replacing, Requested, scopeEnd, ScopeEnd, Shrinking, Steps } from "../state/activity.js";
import { close, resultCell } from "./call.js";
import { booleanAt } from "../operations/compute.js";
import { codeOf } from "../state/frame.js";
import { give, takeFlat } from "../state/location.js";
import { shrink } from "../operations/lists.js";
import type { Machine } from "../state/machine.js";
import { Escaped, type Outcome, Produced } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { store } from "../operations/transfer.js";
import { ErrorValue, plainCell } from "../state/value.js";

function run(machine: mut<Machine>, block: Block): void { machine.push(new Steps(new Cursor(block, 0))); }

// The error keeps the trail of the first time it was thrown. Null if the account does not have enough.
function thrown(machine: mut<Machine>, source: Source, account: mut<Account>, error: ErrorValue): ErrorValue | null {
    if (error.trail !== null) return error;
    if (!account.takeTrail(machine.depth())) return null;
    return new ErrorValue(error.fault, error.text, machine.keepTrail(source));
}

// The operation leaves by its error edge.
export function fail(machine: mut<Machine>, source: Source, account: mut<Account>, operation: OperationId,
    fault: Fault): void {
    const error = thrown(machine, source, account, new ErrorValue(fault, fault.text, null));
    if (error === null) return;
    machine.pass(operation, wayFailed);
    machine.departure = new Departure(new Edge(operation, wayFailed), new Failing(error));
}

function leave(machine: mut<Machine>, source: Source, account: mut<Account>, operation: OperationId, row: Leave): void {
    const code = codeOf(source, machine.frame().code);
    const edge = new Edge(operation, wayLeft);
    const exit = row.exit;
    if (!is<ThrowExit>(exit)) {
        machine.pass(operation, wayLeft);
        machine.departure = new Departure(edge, exit);
        return;
    }
    const value = takeFlat(machine, source, code, exit.error);
    if (!is<ErrorValue>(value)) throw new Error("Expected an error");
    const error = thrown(machine, source, account, value);
    if (error === null) return;
    machine.pass(operation, wayLeft);
    machine.departure = new Departure(edge, new Failing(error));
}

// Begins an operation that contains blocks, or leaves.
export function control(machine: mut<Machine>, source: Source, account: mut<Account>, id: OperationId,
    operation: Scope | Choose | Loop | Protect | Leave): void {
    if (is<Scope>(operation)) machine.open(operation.mark, operation.body);
    else if (is<Choose>(operation)) {
        const test = booleanAt(machine, source, codeOf(source, machine.frame().code), operation.test);
        machine.pass(id, test ? wayYes : wayNo);
        machine.push(new InChoice());
        run(machine, test ? operation.yes : operation.no);
    } else if (is<Loop>(operation)) {
        machine.push(new InLoop(operation, loopBody));
        run(machine, operation.body);
    } else if (is<Leave>(operation)) leave(machine, source, account, id, operation);
    else {
        machine.push(new InBody(operation));
        run(machine, operation.body);
    }
}

// Begins the releases of a scope that ends. False if there are none.
function release(machine: mut<Machine>, code: Verified, mark: ScopeId, departure: Departure): boolean {
    machine.current = departure.edge.operation;
    const goal = departure.goal;
    const exit = is<Breaking>(goal) ? afterRelease(code, mark, departure.edge) : exitOf(code, mark, departure.edge);
    if (exit === null || exit.releases === null) return false;
    machine.departure = null;
    machine.push(new Draining(exit.releases, departure, null));
    return true;
}

function endScope(machine: mut<Machine>, source: Source, scope: InScope): void {
    if (scope.mark.same(rootScope())) throw new Error("Control passes the end of the root block");
    machine.pop();
    const code = codeOf(source, machine.frame().code);
    const operation = last(code.body, scope.body);
    if (operation !== null) {
        const departure = new Departure(new Edge(operation, wayCompleted), scopeEnd);
        if (release(machine, code, scope.mark, departure)) return;
    }
    machine.advance(source);
}

function next(machine: mut<Machine>, source: Source, account: mut<Account>, loop: Loop, where: LoopNext): void {
    if (where.same(after)) {
        machine.advance(source);
        return;
    }
    const round = where.same(enterBody);
    if (round && !account.takeSteps(1)) return;
    machine.push(new InLoop(loop, round ? loopBody : loopStep));
    run(machine, round ? loop.body : loop.step);
}

function finalize(machine: mut<Machine>, protect: Protect, waiting: Departure | null): boolean {
    const finalizer = protect.finalizer;
    if (finalizer === null) return false;
    if (waiting !== null) {
        const goal = waiting.goal;
        if (is<Failing>(goal)) give(machine, finalizer.pending, plainCell(goal.error));
        if (is<Breaking>(goal)) give(machine, finalizer.pending, plainCell(goal.error));
    }
    machine.departure = null;
    machine.push(new InFinalizer(protect, waiting));
    run(machine, finalizer.body);
    return true;
}

// The body or the handler has ended normally.
function protectedEnd(machine: mut<Machine>, source: Source, protect: Protect): void {
    machine.pop();
    if (!finalize(machine, protect, null)) machine.advance(source);
}

// The finalizer has ended normally. What waited goes on.
function finalized(machine: mut<Machine>, source: Source, activity: InFinalizer): void {
    machine.pop();
    const waiting = activity.waiting;
    if (waiting === null) machine.advance(source);
    else machine.departure = waiting;
}

function drained(machine: mut<Machine>, source: Source, account: mut<Account>, draining: Draining): void {
    const then = draining.then;
    const error = draining.error;
    if (is<Shrinking>(then) && shrink(machine, account, then)) return;
    machine.pop();
    if (is<Departure>(then)) {
        if (error !== null) {
            machine.pass(then.edge.operation, wayReleased);
            machine.departure = new Departure(then.edge, new Breaking(error));
            return;
        }
        if (is<ScopeEnd>(then.goal)) machine.advance(source);
        else machine.departure = then;
    } else if (is<Replacing | Installing | Shrinking>(then)) {
        if (is<Replacing>(then)) {
            const code = codeOf(source, machine.frame().code);
            store(machine, source, account, code, then.write);
        }
        if (is<Installing>(then)) machine.memory.write(then.place.object, then.place.position, then.value);
        if (error === null) {
            machine.advance(source);
            return;
        }
        const operation = is<Replacing>(then) ? then.operation : is<Installing>(then) ? then.operation : then.operation;
        machine.pass(operation, wayReleased);
        machine.departure = new Departure(new Edge(operation, wayReleased), new Failing(error));
    } else if (error !== null) machine.blame(error);
}

function produced(machine: Machine, source: Source, exit: ReturnExit): Produced {
    const code = codeOf(source, machine.frame().code);
    const cell = resultCell(machine, source, exit.value);
    const result = code.body.result;
    return new Produced(cell, result === null ? null : result.type);
}

function returned(machine: mut<Machine>, source: Source, account: mut<Account>, calling: Calling, exit: ReturnExit): void {
    const cell = resultCell(machine, source, exit.value);
    machine.pop();
    close(machine, account);
    if (calling.result !== null) give(machine, calling.result, cell);
    machine.advance(source);
}

// What was above the last activity has ended normally.
export function ended(machine: mut<Machine>, source: Source, account: mut<Account>): void {
    const activity = machine.top();
    if (is<InScope>(activity)) endScope(machine, source, activity);
    else if (is<InChoice>(activity)) {
        machine.pop();
        machine.advance(source);
    } else if (is<InLoop>(activity)) {
        machine.pop();
        next(machine, source, account, activity.loop, afterLoop(activity.loop, activity.part, null));
    } else if (is<InBody>(activity)) protectedEnd(machine, source, activity.protect);
    else if (is<InHandler>(activity)) protectedEnd(machine, source, activity.protect);
    else if (is<InFinalizer>(activity)) finalized(machine, source, activity);
    else if (is<Draining>(activity)) drained(machine, source, account, activity);
    else throw new Error("The activity does not end here");
}

function error(departure: Departure): ErrorValue | null {
    const goal = departure.goal;
    if (is<Failing>(goal)) return goal.error;
    return is<Breaking>(goal) ? goal.error : null;
}

// The departure arrives at the loop, or passes it.
function throughLoop(machine: mut<Machine>, source: Source, account: mut<Account>, activity: InLoop,
    departure: Departure): void {
    const goal = departure.goal;
    if (!is<BreakExit>(goal) && !is<ContinueExit>(goal)) return;
    const where = afterLoop(activity.loop, activity.part, goal);
    if (where.same(propagate)) return;
    machine.departure = null;
    next(machine, source, account, activity.loop, where);
}

function throughBody(machine: mut<Machine>, protect: Protect, departure: Departure): void {
    const failure = error(departure);
    const handler = protect.handler;
    if (failure === null || handler === null) {
        finalize(machine, protect, departure);
        return;
    }
    machine.departure = null;
    give(machine, handler.error, plainCell(failure));
    machine.push(new InHandler(protect));
    run(machine, handler.body);
}

// A release has failed after a return, and the error has left this scope, where a region or the body ends. Nobody gets the
// result, so it is released too. False if there is nothing to do.
function abandonResult(machine: mut<Machine>, source: Source, scope: ScopeId, departure: Departure): boolean {
    if (!is<Breaking>(departure.goal) || !departure.edge.way.same(wayLeft)) return false;
    const code = codeOf(source, machine.frame().code);
    const operation = code.body.rows.operations.at(departure.edge.operation).operation;
    if (!is<Leave>(operation) || !is<ReturnExit>(operation.exit)) return false;
    const edge = new Edge(departure.edge.operation, wayReleased);
    const exit = exitOf(code, scope, edge);
    if (exit === null || exit.releases === null) return false;
    machine.departure = null;
    machine.push(new Draining(exit.releases, new Departure(edge, departure.goal), null));
    return true;
}

// An error leaves the body that runs, or the body returns.
function outOfBody(machine: mut<Machine>, source: Source, account: mut<Account>, activity: Calling | Hooked | Requested,
    departure: Departure): Outcome | null {
    if (abandonResult(machine, source, rootScope(), departure)) return null;
    const failure = error(departure);
    if (failure === null) {
        const goal = departure.goal;
        if (!is<ReturnExit>(goal)) throw new Error("The loop is outside of the body");
        machine.departure = null;
        if (is<Requested>(activity)) return produced(machine, source, goal);
        if (is<Calling>(activity)) returned(machine, source, account, activity, goal);
        else {
            machine.pop();
            close(machine, account);
        }
        return null;
    }
    if (is<Requested>(activity)) {
        const trail = failure.trail;
        if (trail === null) throw new Error("An error without a trail");
        return new Escaped(failure.fault, failure.text, trail);
    }
    machine.pop();
    close(machine, account);
    machine.departure = null;
    if (is<Hooked>(activity)) {
        machine.blame(failure);
        return null;
    }
    const operation = machine.current;
    if (operation === null) throw new Error("A call without an operation");
    machine.pass(operation, wayFailed);
    machine.departure = new Departure(new Edge(operation, wayFailed), new Failing(failure));
    return null;
}

// Only a present handler gives an InHandler.
function handlerOf(protect: Protect): Block {
    const handler = protect.handler;
    if (handler === null) throw new Error("InHandler requires a handler");
    return handler.body;
}

// The only operation of a protected region.
function scopeIn(code: Verified, region: Block): ScopeId {
    const id = last(code.body, region);
    if (id === null) throw new Error("Empty protected region");
    const operation = code.body.rows.operations.at(id).operation;
    if (!is<Scope>(operation)) throw new Error("A protected region without a scope");
    return operation.mark;
}

// Takes the last activity away and lets the departure through it.
export function through(machine: mut<Machine>, source: Source, account: mut<Account>,
    departure: Departure): Outcome | null {
    const activity = machine.top();
    if (is<Calling>(activity)) return outOfBody(machine, source, account, activity, departure);
    if (is<Hooked>(activity)) return outOfBody(machine, source, account, activity, departure);
    if (is<Requested>(activity)) return outOfBody(machine, source, account, activity, departure);
    const region = is<InBody>(activity) ? activity.protect.body : is<InHandler>(activity) ? handlerOf(activity.protect) : null;
    if (region !== null) {
        const scope = scopeIn(codeOf(source, machine.frame().code), region);
        if (abandonResult(machine, source, scope, departure)) return null;
    }
    machine.pop();
    if (is<InScope>(activity)) {
        const code = codeOf(source, machine.frame().code);
        release(machine, code, activity.mark, departure);
    } else if (is<InLoop>(activity)) throughLoop(machine, source, account, activity, departure);
    else if (is<InBody>(activity)) throughBody(machine, activity.protect, departure);
    else if (is<InHandler>(activity)) finalize(machine, activity.protect, departure);
    else if (!is<Steps>(activity) && !is<InChoice>(activity) && !is<InFinalizer>(activity)) {
        throw new Error("A release does not let control out");
    }
    return null;
}
