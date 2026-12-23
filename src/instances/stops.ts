import { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import { Block } from "../core/block.js";
import type { BodyRows } from "../core/body.js";
import { type Capture, ClosureBuild } from "../core/build.js";
import { Arithmetic, Bound, Compare, type Compute, Convert, Find, Not, Unary } from "../core/compute.js";
import { Advance, Choose, Finalizer, Handler, Loop, Protect, Scope, Stop } from "../core/control.js";
import { type Operation, OperationRow } from "../core/operation.js";
import type { Operand, Place, PlaceId } from "../core/place.js";
import type { Run } from "../core/run.js";
import { Split } from "../core/split.js";
import { Borrow, Copy, Move, Pin, type Transfer, Unpin, type Write } from "../core/transfer.js";
import { blocksOf } from "../core/walk.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount } from "../platform/list.js";

// What control cannot reach in an instance, because an operation names a field that no member has. Such an operation becomes
// a `Stop`, and its block ends there. The operations behind it are in no block any more. Their rows stay, because ids do not
// change, but each becomes a `Stop` too: whoever reads all rows then finds nothing that the instance does not do.
export class Stops {
    private readonly rows: borrow<BodyRows, rows>;
    // One for each place without a field, and for each operation that names one.
    private places: Uint32Vector;
    private operations: Uint32Vector;

    constructor(rows: BodyRows, root: Block, lost: IdList<Place>) {
        this.rows = rows;
        this.places = zeros(rows.places.count());
        this.operations = zeros(rows.operations.count());
        for (let position: uint32 = 0; position < lost.count(); position += 1) this.places.replace(lost.at(position).position, 1);
        for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
            const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
            if (this.names(operation)) this.operations.replace(position, 1);
        }
        this.leaveOut(root);
    }

    private leaveOut(this: mut<Stops>, root: Block): void {
        let reached = zeros(this.operations.count());
        let blocks = createList<Block>();
        appendRow(blocks, root);
        for (let next: uint32 = 0; next < rowCount(blocks); next += 1) {
            const block = this.block(rowAt(blocks, next));
            for (let position: uint32 = 0; position < block.count; position += 1) {
                const id = this.rows.operation(block, position);
                reached.replace(id.position, 1);
                if (this.operations.at(id.position) !== 0) continue;
                const inside = blocksOf(this.rows.operations.at(id).operation);
                for (let part: uint32 = 0; part < rowCount(inside); part += 1) appendRow(blocks, rowAt(inside, part));
            }
        }
        for (let position: uint32 = 0; position < reached.count(); position += 1) {
            if (reached.at(position) === 0) this.operations.replace(position, 1);
        }
    }

    private place(id: PlaceId): boolean { return this.places.at(id.position) !== 0; }
    private operand(value: Operand): boolean { return is<Id<Place>>(value) && this.place(value); }

    private captures(run: Run<Capture>): boolean {
        for (let position: uint32 = 0; position < run.count; position += 1) {
            if (this.place(this.rows.captures.at(this.rows.pool.at(run, position)).source)) return true;
        }
        return false;
    }

    private moves(operation: Copy | Move | Borrow | Pin | Write): boolean {
        if (is<Copy>(operation)) return this.place(operation.place);
        if (is<Move>(operation)) return this.place(operation.place);
        if (is<Borrow>(operation)) return this.place(operation.place);
        return is<Pin>(operation) ? this.place(operation.place) : this.place(operation.place);
    }

    private computes(operation: Compute): boolean {
        if (is<Arithmetic>(operation)) return this.operand(operation.left) || this.operand(operation.right);
        if (is<Compare>(operation)) return this.operand(operation.left) || this.operand(operation.right);
        if (is<Bound>(operation)) return this.operand(operation.index) || this.operand(operation.length);
        if (is<Unary>(operation)) return this.operand(operation.operand);
        if (is<Not>(operation)) return this.operand(operation.operand);
        if (is<Convert>(operation)) return this.operand(operation.operand);
        if (is<Find>(operation)) return this.place(operation.map) || this.operand(operation.key);
        return this.place(operation.place);
    }

    private names(operation: Operation): boolean {
        if (is<Unpin>(operation)) return false;
        if (is<Transfer>(operation)) return this.moves(operation);
        if (is<Compute>(operation)) return this.computes(operation);
        if (is<ClosureBuild>(operation)) return this.captures(operation.captures);
        if (is<Split>(operation)) return this.operand(operation.at);
        return is<Choose>(operation) && this.operand(operation.test);
    }

    // The block up to the first operation that control cannot reach.
    block(block: Block): Block {
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const id = this.rows.operation(block, position);
            if (this.operations.at(id.position) !== 0) return new Block(block.first, position + 1);
        }
        return block;
    }

    private protect(operation: Protect): Protect {
        const handler = operation.handler;
        const finalizer = operation.finalizer;
        return new Protect(this.block(operation.body),
            handler === null ? null : new Handler(handler.error, this.block(handler.body)),
            finalizer === null ? null : new Finalizer(finalizer.pending, this.block(finalizer.body)));
    }

    // The operation of the instance at this position of the template.
    close(operation: Operation, position: uint32): Operation {
        if (this.operations.at(position) !== 0) return new Stop();
        if (is<Scope>(operation)) return new Scope(operation.mark, this.block(operation.body));
        if (is<Choose>(operation)) return new Choose(operation.test, this.block(operation.yes), this.block(operation.no));
        if (is<Loop>(operation)) return new Loop(operation.mark, this.block(operation.body), this.block(operation.step));
        if (is<Protect>(operation)) return this.protect(operation);
        if (!is<Advance>(operation)) return operation;
        return new Advance(operation.result, operation.sequence, this.block(operation.end), operation.waits);
    }
}
