import { Id } from "../../base/identity/id.js";
import type { Block } from "../../core/storage/block.js";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "../../core/operations/control.js";
import { Edge, wayFailed, wayLeft, wayNo, wayYes } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Verified } from "../../core/bodies/verified.js";
import { BlockWalk, Cursor, loopBody, loopStep } from "../../core/bodies/walk.js";
import { type BlockId, Raising, Value } from "../../core/bodies/ways.js";
import {
    type Site,
    AfterLoop,
    Caller,
    CallerError,
    Completed,
    Empty,
    Finalizer,
    First,
    Handler,
    LoopBody,
    LoopStep,
    Next,
    ResumeWaiting,
    type WaitingId,
} from "../../core/bodies/release.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import type { Fault } from "../../types/domains/operators.js";
import type { Account } from "../state/account.js";
import {
    Calling,
    Departure,
    Draining,
    Hooked,
    InBody,
    InChoice,
    InFinalizer,
    InHandler,
    InLoop,
    Requested,
    Steps,
} from "../state/activity.js";
import { close, grow, resultCell } from "./call.js";
import { booleanAt } from "../operations/compute.js";
import { codeOf } from "../state/frame.js";
import { give, slotCell, takeFlat } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { Escaped, type Outcome, Produced } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { ErrorValue, plainCell } from "../state/value.js";

function first(machine: mut<Machine>, code: Verified, id: BlockId): void {
    const block = code.block(id);
    if (block.count === 0) {
        machine.depart(code, new Empty(id), null, null);
    } else {
        machine.push(new Steps(new Cursor(block, 0)));
    }
}

// Directly entered children only need their occurrence number for Empty.
// The two empty phases of a loop have distinct numbers even if their ranges coincide.
function child(machine: mut<Machine>, code: Verified, owner: OperationId, block: Block, index: uint32): void {
    if (block.count !== 0) {
        machine.push(new Steps(new Cursor(block, 0)));
        return;
    }
    let walk = new BlockWalk(code.body);
    for (let i: uint32 = 0; walk.more(); i += 1) {
        const entry = walk.next(code.body);
        if (entry.owner === owner.position + 1 && entry.ordinal === index) {
            first(machine, code, new Id<Block>(i));
            return;
        }
    }
    throw new Error("Missing block occurrence");
}

function thrown(machine: mut<Machine>, source: Source, account: mut<Account>, error: ErrorValue): ErrorValue | null {
    if (error.trail !== null) {
        return error;
    }
    if (!account.takeTrail(machine.depth())) {
        return null;
    }
    return new ErrorValue(error.fault, error.text, machine.keepTrail(source));
}

export function fail(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    operation: OperationId,
    fault: Fault,
): void {
    const error = thrown(machine, source, account, new ErrorValue(fault, fault.text, null));
    if (error === null) {
        return;
    }
    const code = codeOf(source, machine.frame().code);
    machine.depart(code, new Edge(operation, wayFailed), null, error);
}

function leave(machine: mut<Machine>, source: Source, account: mut<Account>, operation: OperationId, row: Leave): void {
    const code = codeOf(source, machine.frame().code);
    const edge: Site = new Edge(operation, wayLeft);
    const exit = row.exit;
    if (!is<ThrowExit>(exit)) {
        machine.depart(code, edge, null, null);
        return;
    }
    const value = takeFlat(machine, source, code, exit.error);
    if (!is<ErrorValue>(value)) {
        throw new Error("Expected an error");
    }
    const error = thrown(machine, source, account, value);
    if (error !== null) {
        machine.depart(code, edge, null, error);
    }
}

export function control(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    id: OperationId,
    operation: Scope | Choose | Loop | Protect | Leave,
): void {
    const code = codeOf(source, machine.frame().code);
    if (is<Scope>(operation)) {
        machine.open(operation.mark, operation.body);
        child(machine, code, id, operation.body, 0);
    } else if (is<Choose>(operation)) {
        const test = booleanAt(machine, source, code, operation.test);
        machine.push(new InChoice());
        machine.depart(code, new Edge(id, test ? wayYes : wayNo), null, null);
    } else if (is<Loop>(operation)) {
        machine.push(new InLoop(operation, loopBody, 0));
        child(machine, code, id, operation.body, 0);
    } else if (is<Leave>(operation)) {
        leave(machine, source, account, id, operation);
    } else {
        machine.push(new InBody(operation));
        child(machine, code, id, operation.body, 0);
    }
}

function errorIn(machine: Machine, code: Verified, slot: SlotId): ErrorValue {
    const error = slotCell(machine, code, slot).value;
    if (!is<ErrorValue>(error)) {
        throw new Error("Missing escaping error");
    }
    return error;
}

function caller(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    to: Caller | CallerError,
): Outcome | null {
    const code = codeOf(source, machine.frame().code);
    const failure = is<CallerError>(to) ? errorIn(machine, code, to.error) : null;
    const result = is<Caller>(to) ? to.result : null;
    if (failure === null && !is<Value>(result) && code.body.result !== null) {
        throw new Error("Missing result at the end of the root block");
    }
    const value = resultCell(machine, source, is<Value>(result) ? result.slot : null);
    while (true) {
        const frame = machine.pop();
        if (is<Requested>(frame)) {
            if (failure === null) {
                return new Produced(value, is<Value>(result) ? result.type : null);
            }
            const trace = failure.trail;
            if (trace === null) {
                throw new Error("Missing error trail");
            }
            return new Escaped(failure.fault, failure.text, trace);
        }
        if (is<Hooked>(frame)) {
            close(machine, account);
            if (failure !== null) {
                machine.blame(failure);
            }
            return null;
        }
        if (!is<Calling>(frame)) {
            continue;
        }
        close(machine, account);
        if (failure === null) {
            const growth = frame.growth;
            if (growth !== null) {
                machine.memory.push(growth.list, value);
                if (machine.memory.count(growth.list) < growth.count) {
                    grow(machine, source, account, growth);
                    return null;
                }
            } else if (frame.result !== null) {
                give(machine, frame.result, value);
            }
            machine.advance(source);
        } else {
            const id = machine.current;
            if (id === null) {
                throw new Error("Missing failing call");
            }
            const parent = codeOf(source, machine.frame().code);
            machine.depart(parent, new Edge(id, wayFailed), null, failure);
        }
        return null;
    }
}

// Stop at the named operation. No phase encountered here chooses a successor.
function unwind(machine: mut<Machine>, code: Verified, target: OperationId): void {
    while (true) {
        const top = machine.top();
        if (is<Steps>(top)) {
            const operation = top.cursor.current(code.body);
            if (operation !== null && operation.same(target)) {
                machine.current = target;
                return;
            }
        }
        if (is<Calling>(top) || is<Hooked>(top) || is<Requested>(top)) {
            throw new Error("Target outside this body");
        }
        machine.pop();
    }
}

function loop(machine: mut<Machine>, source: Source, account: mut<Account>, to: LoopBody | LoopStep | AfterLoop): void {
    const code = codeOf(source, machine.frame().code);
    while (true) {
        const phase = machine.pop();
        if (is<Calling>(phase) || is<Requested>(phase) || is<Hooked>(phase)) {
            throw new Error("Missing loop");
        }
        if (!is<InLoop>(phase)) {
            continue;
        }
        const mark = is<LoopBody>(to) ? to.loop : is<LoopStep>(to) ? to.loop : to.loop;
        if (!phase.loop.mark.same(mark)) {
            continue;
        }
        const top = machine.top();
        if (!is<Steps>(top)) {
            throw new Error("Missing loop cursor");
        }
        const id = top.cursor.current(code.body);
        if (id === null) {
            throw new Error("Missing loop operation");
        }
        machine.current = id;
        if (is<AfterLoop>(to)) {
            machine.advance(source);
            return;
        }
        const round = is<LoopBody>(to);
        if (round && !account.takeSteps(1)) {
            return;
        }
        machine.push(new InLoop(phase.loop, round ? loopBody : loopStep, phase.cursor));
        child(machine, code, id, round ? phase.loop.body : phase.loop.step, round ? 0 : 1);
        return;
    }
}

function handler(machine: mut<Machine>, code: Verified, to: Handler, departure: Departure): void {
    const reason = code.route(departure.route).reason;
    if (!is<Raising>(reason)) {
        throw new Error("Missing caught error");
    }
    const error = errorIn(machine, code, reason.error);
    unwind(machine, code, to.protect);
    const protect = code.body.rows.operations.at(to.protect).operation;
    if (!is<Protect>(protect) || protect.handler === null) {
        throw new Error("Missing handler");
    }
    give(machine, to.error, plainCell(error));
    machine.push(new InHandler(protect));
    child(machine, code, to.protect, protect.handler.body, 1);
}

function finalize(machine: mut<Machine>, code: Verified, id: WaitingId, departure: Departure): void {
    const waiting = code.waiting(id);
    unwind(machine, code, waiting.protect);
    const protect = code.body.rows.operations.at(waiting.protect).operation;
    if (!is<Protect>(protect)) {
        throw new Error("Missing protect");
    }
    const finalizer = protect.finalizer;
    if (finalizer === null) {
        throw new Error("Missing finalizer");
    }
    const reason = code.route(departure.route).reason;
    const error = is<Raising>(reason) ? errorIn(machine, code, reason.error) : null;
    if (error !== null) {
        give(machine, finalizer.pending, plainCell(error));
    }
    machine.push(new InFinalizer(protect, id, departure, error));
    child(machine, code, waiting.protect, finalizer.body, protect.handler === null ? 1 : 2);
}

function resume(machine: mut<Machine>, code: Verified, id: WaitingId): void {
    while (true) {
        const frame = machine.pop();
        if (is<Calling>(frame) || is<Hooked>(frame) || is<Requested>(frame)) {
            throw new Error("Missing waiting transfer");
        }
        if (!is<InFinalizer>(frame)) {
            continue;
        }
        if (!frame.waiting.same(id)) {
            throw new Error("Different waiting transfer");
        }
        const resume = code.waiting(id).resume;
        const route = code.route(resume);
        const reason = route.reason;
        if (is<Raising>(reason) && frame.error !== null) {
            give(machine, reason.error, plainCell(frame.error));
        }
        machine.push(new Draining(new Departure(frame.departure.start, resume), route.first, 0, null, null));
        return;
    }
}

export function deliver(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    departure: Departure,
): Outcome | null {
    const code = codeOf(source, machine.frame().code);
    const to = code.route(departure.route).to;
    if (is<First>(to)) {
        first(machine, code, to.block);
    } else if (is<Next>(to)) {
        const top = machine.top();
        if (!is<Steps>(top)) {
            throw new Error("Missing current block");
        }
        const next = top.cursor.next();
        const operation = next.current(code.body);
        if (operation === null || !operation.same(to.operation)) {
            throw new Error("Unexpected next operation");
        }
        machine.replace(new Steps(next));
    } else if (is<Completed>(to)) {
        unwind(machine, code, to.operation);
        machine.advance(source);
    } else if (is<LoopBody>(to) || is<LoopStep>(to) || is<AfterLoop>(to)) {
        loop(machine, source, account, to);
    } else if (is<Handler>(to)) {
        handler(machine, code, to, departure);
    } else if (is<Finalizer>(to)) {
        finalize(machine, code, to.waiting, departure);
    } else if (is<ResumeWaiting>(to)) {
        resume(machine, code, to.waiting);
    } else if (is<Caller>(to) || is<CallerError>(to)) {
        return caller(machine, source, account, to);
    } else {
        throw new Error("Unexpected destination in constant evaluation");
    }
    return null;
}
