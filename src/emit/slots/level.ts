import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { mut, uint32 } from "@platform/core";
import { written } from "@program/rows/order";
import { type Outline, Spot } from "@program/rows/outline";

// The blocks of the output: the blocks of core, but the body of a scope belongs to the block around it. The position of an
// operation in a block is its place in the order in which the whole body is written.
export class Levels {
    // By operation: its place in that order, and its block. Then the operation at each place.
    private ranks: Uint32Vector;
    private inside: Uint32Vector;
    private readonly order: IdList<OperationRow>;
    // By block: the block around it, the position there, and how many are around it.
    private outer: Uint32Vector;
    private places: Uint32Vector;
    private depths: Uint32Vector;

    constructor(outline: Outline, body: Body) {
        this.order = written(body.rows, body.root);
        this.ranks = zeros(body.rows.operations.count());
        this.inside = zeros(body.rows.operations.count());
        this.outer = zeros(outline.count());
        this.places = zeros(outline.count());
        this.depths = zeros(outline.count());
        for (let place: uint32 = 0; place < this.order.count(); place += 1) this.ranks.replace(this.order.at(place).position, place);
        // A block has a larger number than the one around it.
        for (let block: uint32 = 0; block < outline.count(); block += 1) {
            const level = this.merged(outline, block);
            for (let position: uint32 = 0; position < outline.size(block); position += 1) {
                this.inside.replace(outline.operation(body.rows, new Spot(block, position)).position, level);
            }
        }
    }

    private merged(this: mut<Levels>, outline: Outline, block: uint32): uint32 {
        const owner = outline.owner(block);
        if (owner === 0) return block;
        const around = this.operation(new Id<OperationRow>(owner - 1));
        this.outer.replace(block, around.block);
        if (outline.scopeOf(block) !== null) return around.block;
        const depth = this.depths.at(around.block) + 1;
        this.places.replace(block, around.position);
        this.depths.replace(block, depth);
        return block;
    }

    operation(id: OperationId): Spot { return new Spot(this.inside.at(id.position), this.ranks.at(id.position)); }

    // A scope shares its enclosing output block. The root has block zero.
    scope(outline: Outline, id: ScopeId): uint32 { return this.outer.at(outline.scope(id)); }

    // The operations in the order in which they are written.
    count(): uint32 { return this.order.count(); }
    ordered(place: uint32): OperationId { return this.order.at(place); }

    // The position in the block of what is at the spot, or of what it is in.
    project(spot: Spot, block: uint32): Spot {
        let at = spot;
        while (at.block !== block) at = this.around(at);
        return at;
    }

    // The operation at a position.
    at(spot: Spot): OperationId { return this.order.at(spot.position); }

    // The first of two positions in the innermost block that contains both.
    join(left: Spot, right: Spot): Spot {
        let first = left;
        let second = right;
        while (first.block !== second.block) {
            if (this.depths.at(first.block) >= this.depths.at(second.block)) first = this.around(first);
            else second = this.around(second);
        }
        return first.position <= second.position ? first : second;
    }

    // Where the block of the spot is in the one around it.
    around(spot: Spot): Spot { return new Spot(this.outer.at(spot.block), this.places.at(spot.block)); }
}
