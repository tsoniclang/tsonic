import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { Block } from "../core/block.js";
import type { BodyRows } from "../core/body.js";
import { Advance, Choose, Loop, Protect, Scope } from "../core/control.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { is, move, type mut, type uint32 } from "../platform/core.js";

// Blocks that still have operations. The last one runs next.
class OpenBlocks {
    private firsts: Uint32Vector;
    private counts: Uint32Vector;

    constructor() {
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 { return this.firsts.count(); }

    push(this: mut<OpenBlocks>, block: Block): void {
        if (block.count === 0) return;
        this.firsts.append(block.first);
        this.counts.append(block.count);
    }

    // The next operation, as a block of its own.
    next(this: mut<OpenBlocks>): Block {
        const last = this.firsts.count() - 1;
        const first = this.firsts.at(last);
        const count = this.counts.at(last);
        if (count === 1) {
            this.firsts.pop();
            this.counts.pop();
        } else {
            this.firsts.replace(last, first + 1);
            this.counts.replace(last, count - 1);
        }
        return new Block(first, 1);
    }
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

function open(blocks: mut<OpenBlocks>, rows: BodyRows, id: OperationId): void {
    const inside = blocksOf(rows.operations.at(id).operation);
    for (let position = rowCount(inside); position > 0; position -= 1) blocks.push(rowAt(inside, position - 1));
}

// All operations of a body as they are written, an operation before those in its blocks.
export function written(rows: BodyRows, root: Block): IdList<OperationRow> {
    let result = new IdList<OperationRow>();
    let blocks = new OpenBlocks();
    blocks.push(root);
    while (blocks.count() !== 0) {
        const id = rows.operation(blocks.next(), 0);
        result.append(id);
        open(blocks, rows, id);
    }
    return move(result);
}
