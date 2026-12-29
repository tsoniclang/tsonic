import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Block } from "@core/storage/block";
import type { Verified } from "@core/bodies/verified";
import type { Body } from "@core/bodies/body";
import { Choose, Loop, Protect, Scope } from "@core/operations/control";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
import { pauses } from "./access.js";
import type { Levels, Location } from "./level.js";

// The points in a block or in an operation: the numbers of the first and of the last one. Both are zero if there is none.
export class PointRange implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly last: uint32;

    constructor(first: uint32, last: uint32) {
        this.first = first;
        this.last = last;
    }

    any(): boolean {
        return this.last !== 0;
    }
}

// The points where a body can wait. They have the numbers 1, 2, … in the order in which the body is written.
export class Points {
    count: uint32;
    // By operation: the first and the last point in it, itself included.
    private firsts: Uint32Vector;
    private lasts: Uint32Vector;
    // By operation: one more than the place of the next one with points in its block of the output, or zero.
    private followed: Uint32Vector;

    constructor(outline: Outline, levels: Levels, code: Verified, running: boolean) {
        const body: borrow<Body> = code.body;
        const allOperations = body.operationCount();
        this.firsts = zeros(allOperations);
        this.lasts = zeros(allOperations);
        this.followed = zeros(allOperations);
        this.count = 0;
        if (running) {
            return;
        }
        let count: uint32 = 0;
        for (let place: uint32 = 0; place < levels.count(); place += 1) {
            const id = levels.ordered(place);
            if (!code.reached(id) || !pauses(code, id)) {
                continue;
            }
            count += 1;
            this.add(outline, id, count);
        }
        this.count = count;
        if (count === 0) {
            return;
        }
        let later = zeros(outline.count());
        for (let place = levels.count(); place > 0; place -= 1) {
            const id = levels.ordered(place - 1);
            const block = levels.operation(id).block;
            this.followed.replace(id.position, later.at(block));
            // What is in a scope belongs to the block around it.
            if (this.lasts.at(id.position) !== 0 && !is<Scope>(body.row(id).operation)) {
                later.replace(block, place);
            }
        }
    }

    // The point belongs to its operation and to all around it.
    private add(this: mut<Points>, outline: Outline, id: OperationId, number: uint32): void {
        let around = id.position + 1;
        while (around !== 0) {
            const operation = around - 1;
            if (this.firsts.at(operation) === 0) {
                this.firsts.replace(operation, number);
            }
            this.lasts.replace(operation, number);
            around = outline.owner(outline.spot(new Id<OperationRow>(operation)).block);
        }
    }

    within(id: OperationId): PointRange {
        return new PointRange(this.firsts.at(id.position), this.lasts.at(id.position));
    }
    follows(id: OperationId): boolean {
        return this.followed.at(id.position) !== 0;
    }
    // Is the first use hidden by the entry test of a later group? The input of the
    // boundary operation still belongs to the preceding group.
    separates(body: Body, levels: Levels, home: Location, position: uint32, after: boolean): boolean {
        const first = levels.at(home);
        const next = this.followed.at(first.position);
        if (next === 0) {
            return false;
        }
        if (next <= position || (after && next === position + 1)) {
            return true;
        }
        // Resume.behind wraps a composite in its own test when another
        // point follows. A direct wait writes its answer outside that test.
        if (position <= home.position || this.lasts.at(first.position) === 0) {
            return false;
        }
        return is<Choose | Loop | Protect>(body.row(first).operation);
    }

    inside(body: Body, block: Block): PointRange {
        let first: uint32 = 0;
        let last: uint32 = 0;
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const range = this.within(body.operation(block, position));
            if (first === 0) {
                first = range.first;
            }
            if (range.any()) {
                last = range.last;
            }
        }
        return new PointRange(first, last);
    }
}
