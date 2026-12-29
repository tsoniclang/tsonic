import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { Choose, type Exit, Leave, Loop, Protect, ReturnExit, Scope } from "@core/operations/control";
import { CallerError, Closer, Finalizer, Handler, type RouteId, type WaitingId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { type Edge } from "@core/bodies/edge";
import type { LoopId, LoopMark } from "@core/storage/marks";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import type { Outline } from "@program/rows/outline";
import type { ExpressionId } from "../frame/expression.js";
import type { Source } from "../frame/source.js";

// A shared native raise must also set the same bypass and waiting state.
// Equal action tails alone say nothing about where their failure arrives.
export function sameFailure(code: Verified, left: RouteId, right: RouteId): boolean {
    const before = code.arrival(left);
    const after = code.arrival(right);
    const first = before.waiting;
    const second = after.waiting;
    if (first === null ? second !== null : second === null || !first.same(second)) {
        return false;
    }
    const closing = before.closing;
    const other = after.closing;
    if (closing === null ? other !== null : other === null || !closing.same(other)) {
        return false;
    }
    const a = code.route(left).to;
    const b = code.route(right).to;
    if (is<Handler>(a) && is<Handler>(b)) {
        return a.protect.same(b.protect) && a.error.same(b.error);
    }
    if (is<Finalizer>(a) && is<Finalizer>(b)) {
        return a.waiting.same(b.waiting);
    }
    if (is<CallerError>(a) && is<CallerError>(b)) {
        return a.error.same(b.error);
    }
    if (!is<Closer>(a) || !is<Closer>(b)) {
        return false;
    }
    const x = a.error;
    const y = b.error;
    return x !== null && y !== null && x.same(y);
}

// A way through a finalizer, and its number in the variable `way`.
export class Passage implements ImplicitlyCopyable {
    // The `try`.
    readonly protect: OperationId;
    readonly edge: Edge | null;
    readonly waiting: WaitingId;
    readonly number: uint32;
    readonly fails: boolean;

    constructor(protect: OperationId, edge: Edge | null, waiting: WaitingId, fails: boolean) {
        this.protect = protect;
        this.edge = edge;
        this.waiting = waiting;
        this.number = waiting.position + 1;
        this.fails = fails;
    }
}

// The `try` with a finalizer whose body is written now.
export class Guard implements ImplicitlyCopyable {
    readonly protect: OperationId;
    // How many kinds of errors can end the body: 0, 1 if all of them release the same behind the finalizer, or 2 if they need numbers.
    readonly kinds: uint32;
    // The variables `way` and `error`. Null if the finalizer never ends.
    readonly way: ExpressionId | null;
    readonly error: ExpressionId | null;
    readonly terminal: OperationId | null;

    constructor(
        protect: OperationId,
        kinds: uint32,
        way: ExpressionId | null,
        error: ExpressionId | null,
        terminal: OperationId | null,
    ) {
        this.terminal = terminal;
        this.protect = protect;
        this.kinds = kinds;
        this.way = way;
        this.error = error;
    }
}

// Follow only a straight tail. A branch, second transfer or nested handler
// must keep the general continuation mechanism.
export function terminalReturn(code: Verified, id: OperationId): OperationId | null {
    const original = code.body.row(id).operation;
    if (!is<Protect>(original) || original.handler !== null) {
        return null;
    }
    let block = original.body;
    while (block.count !== 0) {
        for (let i: uint32 = 0; i + 1 < block.count; i += 1) {
            const op = code.body.row(code.body.operation(block, i)).operation;
            if (is<Choose | Loop | Protect | Scope | Leave>(op)) {
                return null;
            }
        }
        const last = code.body.operation(block, block.count - 1);
        const op = code.body.row(last).operation;
        if (is<Leave>(op) && is<ReturnExit>(op.exit) && code.reached(last)) {
            return last;
        }
        if (!is<Scope>(op)) {
            return null;
        }
        block = op.body;
    }
    return null;
}

// No loop of the program has such a large number.
export function roundOf(operation: OperationId): LoopId {
    return new Id<LoopMark>(0x8000_0000 + operation.position);
}

export class Finalizers {
    private guards: List<Guard>;
    private passages: List<Passage>;

    constructor() {
        this.guards = createList<Guard>();
        this.passages = createList<Passage>();
    }

    open(this: mut<Finalizers>, guard: Guard): void {
        appendRow(this.guards, guard);
    }
    close(this: mut<Finalizers>): void {
        popRow(this.guards);
    }

    active(protect: OperationId): Guard {
        for (let i = rowCount(this.guards); i > 0; i -= 1) {
            const guard = rowAt(this.guards, i - 1);
            if (guard.protect.same(protect)) {
                return guard;
            }
        }
        throw new Error("Expected an active finalizer");
    }

    count(): uint32 {
        return rowCount(this.passages);
    }
    row(position: uint32): Passage {
        return rowAt(this.passages, position);
    }

    // Whether a return, break or continue leaves the body of the try.
    left(protect: OperationId): boolean {
        for (let position: uint32 = 0; position < rowCount(this.passages); position += 1) {
            const row = rowAt(this.passages, position);
            if (row.protect.same(protect) && !row.fails) {
                return true;
            }
        }
        return false;
    }

    // Every published waiting activation keeps its own continuation, even for equal native work.
    remember(this: mut<Finalizers>, guard: Guard, edge: Edge | null, waiting: WaitingId, fails: boolean): void {
        for (let i: uint32 = 0; i < rowCount(this.passages); i += 1) {
            if (rowAt(this.passages, i).waiting.same(waiting)) {
                return;
            }
        }
        appendRow(this.passages, new Passage(guard.protect, edge, waiting, fails));
    }
}

export function exitOf(body: Body, id: OperationId): Exit {
    const operation = body.row(id).operation;
    if (!is<Leave>(operation)) {
        throw new Error("Expected a way out");
    }
    return operation.exit;
}

// Whether a way out from this operation waits behind a `try` around it.
export function passes(source: Source, outline: Outline, id: OperationId): boolean {
    let block = outline.spot(id).block;
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        if (source.guards(owner) && !outline.last(block)) {
            return true;
        }
        block = outline.spot(owner).block;
    }
    return false;
}
