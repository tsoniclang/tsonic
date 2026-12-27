import type { Block } from "@core/storage/block";
import type { BodyRows } from "@core/bodies/body";
import { ClosureBuild } from "@core/operations/build";
import type { InstanceId } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { type borrow, type ImplicitlyCopyable, is, type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";
import { blocksOf } from "@core/bodies/walk";

const deepest: uint32 = 384;

// A block of a body, and how many blocks are around it, with itself.
class Level implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly block: Block;
    readonly depth: uint32;

    constructor(body: uint32, block: Block, depth: uint32) {
        this.body = body;
        this.block = block;
        this.depth = depth;
    }
}

// An operation with a block that is too deep, or null. The body of a closure is inside the block that builds it.
export function tooDeep(program: Program, bodies: BodyList, instance: InstanceId): Origin | null {
    let open = createList<Level>();
    const first = bodies.instance(instance);
    appendRow(open, new Level(first, bodies.code(program, first).body.root, 1));
    while (rowCount(open) !== 0) {
        const level = popRow(open);
        const rows: borrow<BodyRows> = bodies.code(program, level.body).body.rows;
        for (let position: uint32 = 0; position < level.block.count; position += 1) {
            const row = rows.operations.at(rows.operation(level.block, position));
            const operation = row.operation;
            if (is<ClosureBuild>(operation) && program.kernels.deviceOnly(bodies.closure(operation.body))) continue;
            const inside: List<Block> = blocksOf(operation);
            const closes = is<ClosureBuild>(operation);
            if (rowCount(inside) === 0 && !closes) continue;
            if (level.depth === deepest) return row.origin;
            for (let next: uint32 = 0; next < rowCount(inside); next += 1) appendRow(open, new Level(level.body, rowAt(inside, next), level.depth + 1));
            if (!is<ClosureBuild>(operation)) continue;
            const body = bodies.closure(operation.body);
            appendRow(open, new Level(body, bodies.code(program, body).body.root, level.depth + 1));
        }
    }
    return null;
}
