import { Arena } from "../../base/identity/arena.js";
import { is, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Block } from "../storage/block.js";
import type { Body } from "./body.js";
import type { Build } from "../operations/build.js";
import type { Call } from "../operations/call.js";
import type { Compute } from "../operations/compute.js";
import {
    Background,
    Advance,
    Produce,
    Await,
    BreakExit,
    Choose,
    ContinueExit,
    type Exit,
    Leave,
    Loop,
    Protect,
    Scope,
    Start,
    Yield,
} from "../operations/control.js";
import type { Operation, OperationId } from "../operations/operation.js";
import type { Parts } from "../operations/parts.js";
import type { Transfer } from "../operations/transfer.js";

// A saved cursor remains valid while another body runs. It borrows no rows.
export class Cursor implements ImplicitlyCopyable {
    readonly block: Block;
    readonly position: uint32;

    constructor(block: Block, position: uint32) {
        this.block = block;
        this.position = position;
    }

    current(body: Body): OperationId | null {
        if (this.position >= this.block.count) {
            return null;
        }
        return body.rows.operation(this.block, this.position);
    }

    next(): Cursor {
        return new Cursor(this.block, this.position + 1);
    }
}

export function last(body: Body, block: Block): OperationId | null {
    if (block.count === 0) {
        return null;
    }
    return body.rows.operation(block, block.count - 1);
}

class Sequential implements ImplicitlyCopyable {
    constructor() {}
}

export type { Sequential };
const sequential = new Sequential();

function ordinary(
    _operation: Transfer | Compute | Build | Parts | Call | Start | Background | Await | Yield,
): Sequential {
    return sequential;
}

export function control(operation: Operation): Scope | Choose | Loop | Protect | Leave | Advance | Sequential {
    if (is<Scope>(operation)) {
        return operation;
    }
    if (is<Choose>(operation)) {
        return operation;
    }
    if (is<Loop>(operation)) {
        return operation;
    }
    if (is<Protect>(operation)) {
        return operation;
    }
    if (is<Leave>(operation)) {
        return operation;
    }
    if (is<Advance>(operation)) {
        return operation;
    }
    return ordinary(operation);
}

export function advanceWaits(operation: Advance): boolean {
    const item = operation.item;
    return is<Produce>(item) && item.waits;
}

// Whether the body can wait in this operation, and can be closed while it waits.
export function suspends(operation: Operation): boolean {
    return is<Advance>(operation) ? advanceWaits(operation) : is<Start | Await | Yield>(operation);
}

// The blocks of an operation as they are written.
export function blocksOf(operation: Operation): List<Block> {
    let result = createList<Block>();
    if (is<Scope>(operation)) {
        appendRow(result, operation.body);
    } else if (is<Choose>(operation)) {
        appendRow(result, operation.yes);
        appendRow(result, operation.no);
    } else if (is<Advance>(operation)) {
        appendRow(result, operation.end);
    } else if (is<Loop>(operation)) {
        appendRow(result, operation.body);
        appendRow(result, operation.step);
    } else if (is<Protect>(operation)) {
        appendRow(result, operation.body);
        const handler = operation.handler;
        if (handler !== null) {
            appendRow(result, handler.body);
        }
        const finalizer = operation.finalizer;
        if (finalizer !== null) {
            appendRow(result, finalizer.body);
        }
    }
    return move(result);
}

// The root has owner 0. Otherwise owner is one plus the enclosing operation position.
export class Occurrence implements ImplicitlyCopyable {
    readonly block: Block;
    readonly owner: uint32;
    readonly ordinal: uint32;
    readonly last: boolean;

    constructor(block: Block, owner: uint32, ordinal: uint32, last: boolean) {
        this.block = block;
        this.owner = owner;
        this.ordinal = ordinal;
        this.last = last;
    }
}

// The parent is visited before its children and each child before its next sibling.
// Use after checking the tree. Empty blocks remain separate occurrences.
export class BlockWalk {
    private pending: List<Occurrence>;

    constructor(body: Body) {
        this.pending = createList<Occurrence>();
        appendRow(this.pending, new Occurrence(body.root, 0, 0, true));
    }

    more(): boolean {
        return rowCount(this.pending) !== 0;
    }

    next(this: mut<BlockWalk>, body: Body): Occurrence {
        const entry = popRow(this.pending);
        for (let p = entry.block.count; p !== 0; p -= 1) {
            const id = body.rows.operation(entry.block, p - 1);
            const children = blocksOf(body.rows.operations.at(id).operation);
            const count = rowCount(children);
            for (let i = count; i !== 0; i -= 1) {
                appendRow(this.pending, new Occurrence(rowAt(children, i - 1), id.position + 1, i - 1, i === count));
            }
        }
        return entry;
    }
}

export function blockOccurrences(body: Body): Arena<Block> {
    let walk = new BlockWalk(body);
    let occurrences = new Arena<Block>();
    while (walk.more()) {
        occurrences.add(walk.next(body).block);
    }
    return move(occurrences);
}

class LoopPart implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: LoopPart): boolean {
        return this.label === other.label;
    }
}

class LoopNext implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: LoopNext): boolean {
        return this.label === other.label;
    }
}

export type { LoopPart, LoopNext };
export const loopBody = new LoopPart("body");
export const loopStep = new LoopPart("step");
export const enterBody = new LoopNext("enter body");
export const enterStep = new LoopNext("enter step");
export const after = new LoopNext("after");
export const propagate = new LoopNext("propagate");

// A continue leaves the current phase. In particular it cannot skip a for loop's update.
export function afterLoop(loop: Loop, part: LoopPart, exit: Exit | null): LoopNext {
    if (exit !== null) {
        if (is<BreakExit>(exit)) {
            return exit.loop.same(loop.mark) ? after : propagate;
        }
        if (!is<ContinueExit>(exit) || !exit.loop.same(loop.mark)) {
            return propagate;
        }
    }
    return part.same(loopBody) ? enterStep : enterBody;
}
