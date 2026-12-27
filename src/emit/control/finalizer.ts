import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { BreakExit, ContinueExit, type Exit, Leave, ReturnExit } from "@core/operations/control";
import { type Edge, type EdgeWay } from "@core/bodies/edge";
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
    readonly edge: Edge;
    // What the ways with this number release behind the finalizer.
    readonly key: uint32;
    // Zero if all errors release the same.
    readonly number: uint32;
    // Whether an error is on its way.
    readonly fails: boolean;

    constructor(protect: OperationId, edge: Edge, key: uint32, number: uint32, fails: boolean) {
        this.protect = protect;
        this.edge = edge;
        this.key = key;
        this.number = number;
        this.fails = fails;
    }
}

// The `try` with a finalizer whose body is written now.
export class Guard implements ImplicitlyCopyable {
    readonly protect: OperationId;
    // How many loops are around it.
    readonly depth: uint32;
    // How many kinds of errors can end the body: 0, 1 if all of them release the same behind the finalizer, or 2 if they need numbers.
    readonly kinds: uint32;
    // The variables `way` and `error`. Null if the finalizer never ends.
    readonly way: ExpressionId | null;
    readonly error: ExpressionId | null;

    constructor(protect: OperationId, depth: uint32, kinds: uint32, way: ExpressionId | null, error: ExpressionId | null) {
        this.protect = protect;
        this.depth = depth;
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

    // The innermost one around the operation.
    around(): Guard | null {
        const count = rowCount(this.guards);
        return count === 0 ? null : rowAt(this.guards, count - 1);
    }

    // A handler can defer an ordinary exit, but only a source finalizer resumes a close.
    continuing(source: Source, way: EdgeWay): Guard | null {
        for (let i = rowCount(this.guards); i > 0; i -= 1) {
            const guard = rowAt(this.guards, i - 1);
            if (source.defers(guard.protect, way)) return guard;
        }
        return null;
    }

    count(): uint32 { return rowCount(this.passages); }
    row(position: uint32): Passage { return rowAt(this.passages, position); }

    // All errors of the body have the number zero.
    same(this: mut<Finalizers>, protect: OperationId, edge: Edge, key: uint32): void {
        appendRow(this.passages, new Passage(protect, edge, key, 0, true));
    }

    // Whether a return, break or continue leaves the body of the try.
    left(protect: OperationId): boolean {
        for (let position: uint32 = 0; position < rowCount(this.passages); position += 1) {
            const row = rowAt(this.passages, position);
            if (row.protect.same(protect) && !row.fails) return true;
        }
        return false;
    }

    // The number of a way through the innermost finalizer. Ways that release the same and have the same target have one number.
    number(this: mut<Finalizers>, body: Body, guard: Guard, edge: Edge, key: uint32, fails: boolean): uint32 {
        let count: uint32 = 0;
        for (let position: uint32 = 0; position < rowCount(this.passages); position += 1) {
            const row = rowAt(this.passages, position);
            if (!row.protect.same(guard.protect)) continue;
            count += 1;
            if (row.fails === fails && row.key === key && (fails || sameTarget(body, row.edge.operation, edge.operation))) return row.number;
        }
        appendRow(this.passages, new Passage(guard.protect, edge, key, count + 1, fails));
        return count + 1;
    }
}

function sameTarget(body: Body, first: OperationId, second: OperationId): boolean {
    const one = exitOf(body, first);
    const other = exitOf(body, second);
    if (is<ReturnExit>(one) && is<ReturnExit>(other)) {
        const value = one.value;
        const wanted = other.value;
        return value === null ? wanted === null : wanted !== null && value.same(wanted);
    }
    if (is<BreakExit>(one) && is<BreakExit>(other)) return one.loop.same(other.loop);
    return is<ContinueExit>(one) && is<ContinueExit>(other) && one.loop.same(other.loop);
}

export function exitOf(body: Body, id: OperationId): Exit {
    const operation = body.rows.operations.at(id).operation;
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
