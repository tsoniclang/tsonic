import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { type Exit, Leave } from "@core/operations/control";
import type { WaitingId } from "@core/bodies/release";
import { type Edge } from "@core/bodies/edge";
import type { LoopId, LoopMark, ScopeId } from "@core/storage/marks";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import type { Outline } from "@program/rows/outline";
import type { ExpressionId } from "../frame/expression.js";
import type { Source } from "../frame/source.js";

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

    constructor(protect: OperationId, kinds: uint32, way: ExpressionId | null, error: ExpressionId | null) {
        this.protect = protect;
        this.kinds = kinds;
        this.way = way;
        this.error = error;
    }
}

// No loop of the program has such a large number.
export function roundOf(operation: OperationId): LoopId { return new Id<LoopMark>(0x8000_0000 + operation.position); }

export class Finalizers {
    private guards: List<Guard>;
    private passages: List<Passage>;

    constructor() {
        this.guards = createList<Guard>();
        this.passages = createList<Passage>();
    }

    open(this: mut<Finalizers>, guard: Guard): void { appendRow(this.guards, guard); }
    close(this: mut<Finalizers>): void { popRow(this.guards); }

    active(protect: OperationId): Guard {
        for (let i = rowCount(this.guards); i > 0; i -= 1) {
            const guard = rowAt(this.guards, i - 1);
            if (guard.protect.same(protect)) return guard;
        }
        throw new Error("Expected an active finalizer");
    }

    // The innermost one around the operation.
    around(): Guard | null {
        const count = rowCount(this.guards);
        return count === 0 ? null : rowAt(this.guards, count - 1);
    }

    count(): uint32 { return rowCount(this.passages); }
    row(position: uint32): Passage { return rowAt(this.passages, position); }

    // Whether a return, break or continue leaves the body of the try.
    left(protect: OperationId): boolean {
        for (let position: uint32 = 0; position < rowCount(this.passages); position += 1) {
            const row = rowAt(this.passages, position);
            if (row.protect.same(protect) && !row.fails) return true;
        }
        return false;
    }

    // Every published waiting activation keeps its own continuation, even for equal native work.
    remember(this: mut<Finalizers>, guard: Guard, edge: Edge | null, waiting: WaitingId, fails: boolean): void {
        for (let i: uint32 = 0; i < rowCount(this.passages); i += 1) {
            if (rowAt(this.passages, i).waiting.same(waiting)) return;
        }
        appendRow(this.passages, new Passage(guard.protect, edge, waiting, fails));
    }
}

export function exitOf(body: Body, id: OperationId): Exit {
    const operation = body.row(id).operation;
    if (!is<Leave>(operation)) throw new Error("Expected a way out");
    return operation.exit;
}

// Whether the scope is inside of the `try`, but not in its finalizer.
export function guarded(outline: Outline, protect: OperationId, scope: ScopeId): boolean {
    const owner = outline.owner(outline.scope(scope));
    if (owner === 0) return false;
    const operation = new Id<OperationRow>(owner - 1);
    if (!outline.contains(protect, operation)) return false;
    let block = outline.inside(protect);
    while (!outline.last(block)) block += 1;
    return !outline.within(block, operation);
}

// Whether a way out from this operation waits behind a `try` around it.
export function passes(source: Source, outline: Outline, id: OperationId): boolean {
    let block = outline.spot(id).block;
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        if (source.guards(owner) && !outline.last(block)) return true;
        block = outline.spot(owner).block;
    }
    return false;
}
