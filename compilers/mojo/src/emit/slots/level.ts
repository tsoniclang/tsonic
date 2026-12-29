import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import { written } from "@program/rows/order";
import type { Outline } from "@program/rows/outline";

// A position in the native output after merging scopes. Its rank is global in emission order.
export class Location implements ImplicitlyCopyable {
    readonly block: uint32;
    readonly position: uint32;

    constructor(block: uint32, position: uint32) {
        this.block = block;
        this.position = position;
    }
}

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
    private tails: Uint32Vector;

    constructor(outline: Outline, body: Body) {
        this.order = written(body, body.root);
        this.ranks = zeros(body.operationCount());
        this.inside = zeros(body.operationCount());
        this.outer = zeros(outline.count());
        this.places = zeros(outline.count());
        this.depths = zeros(outline.count());
        this.tails = zeros(outline.count());
        let blocks = zeros(outline.count());
        for (let place: uint32 = 0; place < this.order.count(); place += 1) {
            const id = this.order.at(place);
            this.ranks.replace(id.position, place);
            const spot = outline.spot(id);
            if (spot.position === 0) {
                blocks.replace(spot.block, this.merged(outline, spot.block));
            }
            this.inside.replace(id.position, blocks.at(spot.block));
            if (spot.position + 1 === outline.size(spot.block)) {
                this.tails.replace(spot.block, id.position);
            }
        }
    }

    last(block: uint32): OperationId {
        return new Id<OperationRow>(this.tails.at(block));
    }

    private merged(this: mut<Levels>, outline: Outline, block: uint32): uint32 {
        const owner = outline.owner(block);
        if (owner === 0) {
            return block;
        }
        const around = this.operation(new Id<OperationRow>(owner - 1));
        this.outer.replace(block, around.block);
        if (outline.scopeOf(block) !== null) {
            return around.block;
        }
        const depth = this.depths.at(around.block) + 1;
        this.places.replace(block, around.position);
        this.depths.replace(block, depth);
        return block;
    }

    operation(id: OperationId): Location {
        return new Location(this.inside.at(id.position), this.ranks.at(id.position));
    }

    // A scope shares its enclosing output block. The root has block zero.
    scope(outline: Outline, id: ScopeId): uint32 {
        return this.outer.at(outline.scope(id));
    }

    // The operations in the order in which they are written.
    count(): uint32 {
        return this.order.count();
    }
    ordered(place: uint32): OperationId {
        return this.order.at(place);
    }

    // The position in the block of what is at the spot, or of what it is in.
    project(spot: Location, block: uint32): Location {
        let at = spot;
        while (at.block !== block) {
            at = this.around(at);
        }
        return at;
    }

    // The operation at a position.
    at(spot: Location): OperationId {
        return this.order.at(spot.position);
    }

    // The first of two positions in the innermost block that contains both.
    join(left: Location, right: Location): Location {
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

    // Where the block of the spot is in the one around it.
    around(spot: Location): Location {
        return new Location(this.outer.at(spot.block), this.places.at(spot.block));
    }
}
