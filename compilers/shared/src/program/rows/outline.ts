import { PairIndex } from "../../base/identity/pair-index.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { FlagChange, RouteId, Start, StartId } from "../../core/bodies/release.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Block } from "../../core/storage/block.js";
import type { Body } from "../../core/bodies/body.js";
import { Scope } from "../../core/operations/control.js";
import { rootScope, type ScopeId, type ScopeMark } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { BlockWalk, type Occurrence } from "../../core/bodies/walk.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";

// An operation by its block and its position there.
export class Spot implements ImplicitlyCopyable {
    readonly block: uint32;
    readonly position: uint32;

    constructor(block: uint32, position: uint32) {
        this.block = block;
        this.position = position;
    }
}

// The blocks of a body as a tree. The root has the number 0, and a block has a larger number than the one around it.
export class Outline {
    private blocks: Uint32Vector;
    private positions: Uint32Vector;
    // One more than the operation that contains the block. The root has zero.
    private owners: Uint32Vector;
    // For each operation with blocks the number of its first one.
    private contents: Uint32Vector;
    // For each scope the number of its body, and for each block one more than its scope, or zero.
    private scopes: Uint32Vector;
    private marks: Uint32Vector;
    // A following sibling can be separated from its predecessor by a whole subtree.
    private lasts: Uint32Vector;
    private firsts: Uint32Vector;
    private counts: Uint32Vector;

    constructor(body: Body) {
        this.blocks = zeros(body.operationCount());
        this.positions = zeros(body.operationCount());
        this.contents = zeros(body.operationCount());
        this.owners = new Uint32Vector(0xffff_ffff);
        this.scopes = zeros(body.scopeCount());
        this.marks = new Uint32Vector(0xffff_ffff);
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.counts = new Uint32Vector(0xffff_ffff);
        this.lasts = new Uint32Vector(0xffff_ffff);
        let walk = new BlockWalk(body);
        while (walk.more()) {
            this.number(body, walk.next(body));
        }
    }

    count(): uint32 {
        return this.owners.count();
    }
    size(block: uint32): uint32 {
        return this.counts.at(block);
    }
    spot(operation: OperationId): Spot {
        return new Spot(this.blocks.at(operation.position), this.positions.at(operation.position));
    }

    // The operation at a position of a block.
    operation(body: Body, spot: Spot): OperationId {
        return body.operation(new Block(this.firsts.at(spot.block), this.counts.at(spot.block)), spot.position);
    }

    // The number of the first block that belongs to the operation.
    inside(operation: OperationId): uint32 {
        return this.contents.at(operation.position);
    }

    // One more than the position of the operation that contains the block, or zero for the root.
    owner(block: uint32): uint32 {
        return this.owners.at(block);
    }
    scope(scope: ScopeId): uint32 {
        return this.scopes.at(scope.position);
    }

    // Whether the block is the last one of its operation. In a `Protect` with a finalizer that is the finalizer.
    last(block: uint32): boolean {
        return this.lasts.at(block) !== 0;
    }

    // The scope whose body is this block, or null.
    scopeOf(block: uint32): ScopeId | null {
        const mark = this.marks.at(block);
        return mark === 0 ? null : new Id<ScopeMark>(mark - 1);
    }

    // The position in the block of the operation that contains this one.
    inBlock(operation: OperationId, block: uint32): uint32 {
        let spot = this.spot(operation);
        while (spot.block !== block) {
            spot = this.spot(new Id<OperationRow>(this.owner(spot.block) - 1));
        }
        return spot.position;
    }

    // Whether the operation is one of the blocks of the other, at any depth.
    contains(outer: OperationId, operation: OperationId): boolean {
        let block = this.spot(operation).block;
        while (block !== 0) {
            const owner = this.owner(block) - 1;
            if (owner === outer.position) {
                return true;
            }
            block = this.blocks.at(owner);
        }
        return false;
    }

    // Whether the operation is in the block, at any depth.
    within(block: uint32, operation: OperationId): boolean {
        let around = this.spot(operation).block;
        while (around > block) {
            around = this.blocks.at(this.owner(around) - 1);
        }
        return around === block;
    }

    private number(this: mut<Outline>, body: Body, item: Occurrence): void {
        const block = this.owners.count();
        this.owners.append(item.owner);
        this.marks.append(0);
        this.firsts.append(item.block.first);
        this.counts.append(item.block.count);
        this.lasts.append(item.last ? 1 : 0);
        if (item.owner === 0) {
            this.marks.replace(block, rootScope().position + 1);
        } else if (item.ordinal === 0) {
            this.contents.replace(item.owner - 1, block);
            const operation = body.row(new Id<OperationRow>(item.owner - 1)).operation;
            if (is<Scope>(operation)) {
                this.scopes.replace(operation.mark.position, block);
                this.marks.replace(block, operation.mark.position + 1);
            }
        }
        for (let position: uint32 = 0; position < item.block.count; position += 1) {
            const id = body.operation(item.block, position);
            this.blocks.replace(id.position, block);
            this.positions.replace(id.position, position);
        }
    }
}

// A sparse index of changes at starts. Changes at actions belong to
// the action itself and cannot occur on a route without work.
export class StartChanges {
    private starts: PairIndex;

    constructor(code: Verified) {
        this.starts = new PairIndex();
        for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
            const at = code.change(new Id<FlagChange>(i)).at;
            if (is<Id<Start>>(at)) {
                this.starts.insert(at.position, 0, 1);
            }
        }
    }

    at(start: StartId): boolean {
        return this.starts.lookup(start.position, 0) !== null;
    }

    // A straight transfer carries no end, installation or flag write
    // and does not enter or leave a pending handler or close.
    quiet(code: Verified, start: StartId, route: RouteId): boolean {
        if (code.route(route).first !== null || this.at(start)) {
            return false;
        }
        return this.sameContext(code, start, route);
    }

    sameContext(code: Verified, start: StartId, route: RouteId): boolean {
        const before = code.start(start);
        const after = code.arrival(route);
        const waiting = before.waiting;
        const closing = before.closing;
        const nextWaiting = after.waiting;
        const nextClosing = after.closing;
        if (waiting === null ? nextWaiting !== null : nextWaiting === null || !waiting.same(nextWaiting)) {
            return false;
        }
        if (closing === null ? nextClosing !== null : nextClosing === null || !closing.same(nextClosing)) {
            return false;
        }
        return true;
    }
}
