/** [lld]
 * Owns: Execution order, the blocks of an operation and whether a body can wait in it. Each block occurrence carries
 *   its zero-based ordinal among the written children of its owner, including empty siblings. The root has ordinal
 *   zero.
 */

import { design } from "../../design.js";
import { Arena } from "../../base/identity/arena.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Block } from "../storage/block.js";
import type { Body } from "./body.js";
import { Advance, Choose, type Exit, Leave, Loop, Protect, Scope } from "../operations/control.js";
import type { Operation, OperationId } from "../operations/operation.js";

export class Cursor implements ImplicitlyCopyable {
    readonly block: Block;
    readonly position: uint32;

    constructor(block: Block, position: uint32) {
        design();
    }

    current(body: Body): OperationId | null {
        design();
    }

    next(): Cursor {
        design();
    }
}

export function last(body: Body, block: Block): OperationId | null {
    design();
}

class Sequential implements ImplicitlyCopyable {
    constructor() {}
}

export type { Sequential };

export function control(operation: Operation): Scope | Choose | Loop | Protect | Leave | Advance | Sequential {
    design();
}

export function advanceWaits(operation: Advance): boolean {
    design();
}

export function suspends(operation: Operation): boolean {
    design();
}

export function blocksOf(operation: Operation): List<Block> {
    design();
}

export class Occurrence implements ImplicitlyCopyable {
    readonly block: Block;
    readonly owner: uint32;
    readonly ordinal: uint32;
    readonly last: boolean;

    constructor(block: Block, owner: uint32, ordinal: uint32, last: boolean) {
        design();
    }
}

export class BlockWalk {
    constructor(body: Body) {
        design();
    }

    more(): boolean {
        design();
    }

    next(this: mut<BlockWalk>, body: Body): Occurrence {
        design();
    }
}

export function blockOccurrences(body: Body): Arena<Block> {
    design();
}

class LoopPart implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: LoopPart): boolean {
        design();
    }
}

class LoopNext implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: LoopNext): boolean {
        design();
    }
}

export type { LoopPart, LoopNext };
export const loopBody = new LoopPart("body");
export const loopStep = new LoopPart("step");
export const enterBody = new LoopNext("enter body");
export const enterStep = new LoopNext("enter step");
export const after = new LoopNext("after");
export const propagate = new LoopNext("propagate");

export function afterLoop(loop: Loop, part: LoopPart, exit: Exit | null): LoopNext {
    design();
}
