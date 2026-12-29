import type { Block } from "@core/storage/block";
import type { Verified } from "@core/bodies/verified";
import { Choose } from "@core/operations/control";
import { ClosureBuild } from "@core/operations/build";
import type { InstanceId } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { type borrow, type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";
import { blocksOf } from "@core/bodies/walk";

const deepest: uint32 = 384;

// Only the last reached choice in a no arm continues the same chain.
// Return count for an ordinary block, including an empty one.
export function alternative(code: Verified, block: Block): uint32 {
    let end = block.count;
    while (end !== 0) {
        end -= 1;
        const id = code.body.operation(block, end);
        if (code.reached(id)) {
            return is<Choose>(code.body.row(id).operation) ? end : block.count;
        }
    }
    return block.count;
}

// A block of a body, and how many blocks are around it, with itself.
class Level implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly block: Block;
    readonly depth: uint32;

    readonly continuation: uint32;

    constructor(body: uint32, block: Block, depth: uint32, continuation: uint32) {
        this.continuation = continuation;
        this.body = body;
        this.block = block;
        this.depth = depth;
    }
}

// An operation with a block that is too deep, or null. The body of a closure is inside the block that builds it.
export function tooDeep(program: Program, bodies: BodyList, instance: InstanceId): Origin | null {
    let open = createList<Level>();
    const first = bodies.instance(instance);
    appendRow(open, new Level(first, bodies.code(program, first).body.root, 1, 0xffff_ffff));
    while (rowCount(open) !== 0) {
        const level = popRow(open);
        const code: borrow<Verified> = bodies.code(program, level.body);
        for (let position: uint32 = 0; position < level.block.count; position += 1) {
            const row = code.body.row(code.body.operation(level.block, position));
            const operation = row.operation;
            if (is<ClosureBuild>(operation) && program.kernels.deviceOnly(bodies.closure(operation.body))) {
                continue;
            }
            const depth = position === level.continuation ? level.depth - 1 : level.depth;
            if (is<Choose>(operation)) {
                if (depth === deepest) {
                    return row.origin;
                }
                appendRow(open, new Level(level.body, operation.yes, depth + 1, operation.yes.count));
                appendRow(open, new Level(level.body, operation.no, depth + 1, alternative(code, operation.no)));
                continue;
            }
            const inside: List<Block> = blocksOf(operation);
            const closes = is<ClosureBuild>(operation);
            if (rowCount(inside) === 0 && !closes) {
                continue;
            }
            if (depth === deepest) {
                return row.origin;
            }
            for (let next: uint32 = 0; next < rowCount(inside); next += 1) {
                appendRow(open, new Level(level.body, rowAt(inside, next), depth + 1, 0xffff_ffff));
            }
            if (!is<ClosureBuild>(operation)) {
                continue;
            }
            const body = bodies.closure(operation.body);
            appendRow(open, new Level(body, bodies.code(program, body).body.root, depth + 1, 0xffff_ffff));
        }
    }
    return null;
}
