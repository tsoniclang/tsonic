import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { is, type ImplicitlyCopyable, move, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Block } from "../storage/block.js";
import type { Body } from "./body.js";
import type { Build } from "../operations/build.js";
import type { Call } from "../operations/call.js";
import type { Compute } from "../operations/compute.js";
import { Background, Advance, Produce, Await, BreakExit, Choose, ContinueExit, type Exit, Leave, Loop, Protect, Scope, Start,
    Yield } from "../operations/control.js";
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
        if (this.position >= this.block.count) return null;
        return body.rows.operation(this.block, this.position);
    }

    next(): Cursor { return new Cursor(this.block, this.position + 1); }
}

export function last(body: Body, block: Block): OperationId | null {
    if (block.count === 0) return null;
    return body.rows.operation(block, block.count - 1);
}

class Sequential implements ImplicitlyCopyable {
    constructor() {}
}

export type { Sequential };
const sequential = new Sequential();

function ordinary(_operation: Transfer | Compute | Build | Parts | Call | Start | Background | Await | Yield): Sequential {
    return sequential;
}

export function control(operation: Operation): Scope | Choose | Loop | Protect | Leave | Advance | Sequential {
    if (is<Scope>(operation)) return operation;
    if (is<Choose>(operation)) return operation;
    if (is<Loop>(operation)) return operation;
    if (is<Protect>(operation)) return operation;
    if (is<Leave>(operation)) return operation;
    if (is<Advance>(operation)) return operation;
    return ordinary(operation);
}

// Whether the body can wait in this operation, and can be closed while it waits.
export function suspends(operation: Operation): boolean {
    if (!is<Advance>(operation)) return is<Start | Await | Yield>(operation);
    const item = operation.item;
    return is<Produce>(item) && item.waits;
}

// The blocks of an operation as they are written.
export function blocksOf(operation: Operation): List<Block> {
    let result = createList<Block>();
    if (is<Scope>(operation)) appendRow(result, operation.body);
    else if (is<Choose>(operation)) {
        appendRow(result, operation.yes);
        appendRow(result, operation.no);
    } else if (is<Advance>(operation)) appendRow(result, operation.end);
    else if (is<Loop>(operation)) {
        appendRow(result, operation.body);
        appendRow(result, operation.step);
    } else if (is<Protect>(operation)) {
        appendRow(result, operation.body);
        const handler = operation.handler;
        if (handler !== null) appendRow(result, handler.body);
        const finalizer = operation.finalizer;
        if (finalizer !== null) appendRow(result, finalizer.body);
    }
    return move(result);
}

// Root first, then children of each block in table order. Equal ranges still get distinct ids.
// Use only after checking that the operations form a tree.
export function blockOccurrences(body: Body): Arena<Block> {
    let occurrences = new Arena<Block>();
    occurrences.add(body.root);
    for (let index: uint32 = 0; index < occurrences.count(); index += 1) {
        const block: Block = occurrences.at(new Id<Block>(index));
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const at = body.rows.operation(block, position);
            const children = blocksOf(body.rows.operations.at(at).operation);
            for (let i: uint32 = 0; i < rowCount(children); i += 1) occurrences.add(rowAt(children, i));
        }
    }
    return move(occurrences);
}

class LoopPart implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: LoopPart): boolean { return this.label === other.label; }
}

class LoopNext implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: LoopNext): boolean { return this.label === other.label; }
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
        if (is<BreakExit>(exit)) return exit.loop.same(loop.mark) ? after : propagate;
        if (!is<ContinueExit>(exit) || !exit.loop.same(loop.mark)) return propagate;
    }
    return part.same(loopBody) ? enterStep : enterBody;
}
