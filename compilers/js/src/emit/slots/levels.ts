import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import type { Block } from "@core/storage/block";
import { Protect } from "@core/operations/control";
import type { ScopeId, ScopeMark } from "@core/storage/marks";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { written } from "@program/rows/order";
import type { Outline } from "@program/rows/outline";
import type { Projection } from "@program/targets/control/releases";
import type { Region } from "@program/targets/control/regions";

// A JS declaration position. Its block can be an emitted try, and its
// position is in whole-body order, unlike an operation's local index.
export class Spot implements ImplicitlyCopyable {
    readonly block: uint32;
    readonly position: uint32;

    constructor(block: uint32, position: uint32) {
        this.block = block;
        this.position = position;
    }
}

// The blocks of the output while a body is written: the blocks of the core without the bodies of scopes, which add no
// braces, and the regions of the scopes. A region has the number of its scope after all blocks. A position in a block is
// the place of an operation in the order in which the whole body is written.
export class Levels {
    // How many blocks the core has.
    private readonly blocks: uint32;
    // By operation: its place in the written order, and its block. Then the operation at each place.
    private ranks: Uint32Vector;
    private inside: Uint32Vector;
    private readonly order: IdList<OperationRow>;
    // By block: the position in the block around it, and how many are around it.
    private outer: Uint32Vector;
    private places: Uint32Vector;
    private depths: Uint32Vector;
    private guarded: Uint32Vector;

    constructor(outline: Outline, projection: Projection, code: Verified) {
        const body: borrow<Body> = code.body;
        const count = outline.count() + body.scopeCount();
        this.blocks = outline.count();
        this.order = written(body, body.root);
        this.ranks = zeros(body.operationCount());
        this.inside = zeros(body.operationCount());
        this.outer = zeros(count);
        this.places = zeros(count);
        this.depths = zeros(count);
        this.guarded = zeros(count);
        for (let place: uint32 = 0; place < this.order.count(); place += 1) {
            this.ranks.replace(this.order.at(place).position, place);
        }
        // A block has a larger number than the one around it.
        for (let block: uint32 = 0; block < outline.count(); block += 1) {
            this.operations(outline, projection, code, block);
        }
    }

    // The block of the output for what no region of this block contains.
    private merged(this: mut<Levels>, outline: Outline, block: uint32): uint32 {
        const owner = outline.owner(block);
        if (owner === 0) {
            return block;
        }
        const around = this.operation(new Id<OperationRow>(owner - 1));
        if (outline.scopeOf(block) !== null) {
            return around.block;
        }
        this.nest(block, around);
        return block;
    }

    private nest(this: mut<Levels>, block: uint32, around: Spot): void {
        this.outer.replace(block, around.block);
        this.places.replace(block, around.position);
        const depth = this.depths.at(around.block) + 1;
        this.depths.replace(block, depth);
    }

    private operations(
        this: mut<Levels>,
        outline: Outline,
        projection: Projection,
        code: Verified,
        block: uint32,
    ): void {
        const level = this.merged(outline, block);
        const scope = outline.scopeOf(block);
        let first: uint32 = 0;
        let after: uint32 = 0;
        if (scope !== null) {
            const region: borrow<Region | null> = projection.region(scope);
            if (region !== null) {
                first = region.first;
                after = region.after;
            }
        }
        const rows = code.block(new Id<Block>(block));
        const owner = outline.owner(block);
        if (owner !== 0 && level === block) {
            const operation = code.body.row(new Id<OperationRow>(owner - 1)).operation;
            const inside = is<Protect>(operation) && operation.finalizer !== null && !outline.last(block);
            if (inside || this.guarded.at(this.outer.at(block)) !== 0) {
                this.guarded.replace(block, 1);
            }
        }
        for (let position: uint32 = 0; position < outline.size(block); position += 1) {
            const id = code.body.operation(rows, position);
            if (scope === null || position < first || position >= after) {
                this.inside.replace(id.position, level);
                continue;
            }
            const number = this.blocks + scope.position;
            const start = new Spot(level, this.ranks.at(id.position));
            if (position === first) {
                this.nest(number, start);
                const guarded = this.guarded.at(level);
                this.guarded.replace(number, guarded);
            }
            this.inside.replace(id.position, number);
        }
    }

    guardedAt(id: OperationId): boolean {
        return this.guarded.at(this.inside.at(id.position)) !== 0;
    }

    operation(id: OperationId): Spot {
        return new Spot(this.inside.at(id.position), this.ranks.at(id.position));
    }

    // The operation at a position.
    at(spot: Spot): OperationId {
        return this.order.at(spot.position);
    }

    // The scope whose `try` begins at this position, if the position is not in that `try`.
    begins(spot: Spot): ScopeId | null {
        const block = this.operation(this.at(spot)).block;
        return block === spot.block ? null : new Id<ScopeMark>(block - this.blocks);
    }

    // The position in the next block outside.
    around(spot: Spot): Spot {
        return new Spot(this.outer.at(spot.block), this.places.at(spot.block));
    }

    // Whether the first block is the second one, or only regions are between them.
    opens(outer: uint32, inner: uint32): boolean {
        let block = inner;
        while (block !== outer) {
            if (block < this.blocks) {
                return false;
            }
            block = this.outer.at(block);
        }
        return true;
    }

    // The position from which the `catch` or `finally` of the scope sees the slots of this one.
    outside(scope: ScopeId, spot: Spot): Spot {
        const region = this.blocks + scope.position;
        // Only a region has a block around it.
        return this.depths.at(region) === 0
            ? spot
            : this.join(spot, new Spot(this.outer.at(region), this.places.at(region)));
    }

    // The first of two positions in the innermost block that contains both.
    join(left: Spot, right: Spot): Spot {
        let first = left;
        let second = right;
        while (first.block !== second.block) {
            if (this.depths.at(first.block) >= this.depths.at(second.block)) {
                first = this.around(first);
            } else {
                second = this.around(second);
            }
        }
        return first.position <= second.position ? first : second;
    }
}
