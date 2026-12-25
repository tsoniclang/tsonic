import type { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ArrayBuild, type Build, ClosureBuild, InterfaceBuild, Join, Widen } from "../../core/operations/build.js";
import { Call, ValueTarget } from "../../core/operations/call.js";
import { Arithmetic, Bound, Compare, type Compute, Convert, Find, Not, OpenCompute, Test, Unary } from "../../core/operations/compute.js";
import type { Constant } from "../../core/storage/constant.js";
import { Await, Choose, type Control, Leave, ThrowExit, Yield } from "../../core/operations/control.js";
import type { ModuleConstantKey } from "../../core/storage/key.js";
import type { Operation } from "../../core/operations/operation.js";
import { type Parts, partsOf } from "../../core/operations/parts.js";
import type { Operand, PlaceId, Taken } from "../../core/storage/place.js";
import type { Run } from "../../core/storage/run.js";
import type { Slot } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { Borrow, Copy, Move, Pin, type Transfer, Unpin } from "../../core/operations/transfer.js";
import { is, type mut, type uint32 } from "../../platform/core.js";

// The constants that one operation reads. What the blocks inside the operation read is not included.
export class Operands {
    values: IdList<Constant>;
    globals: IdList<ModuleConstantKey>;

    constructor() {
        this.values = new IdList<Constant>();
        this.globals = new IdList<ModuleConstantKey>();
    }

    read(this: mut<Operands>, rows: BodyRows, operation: Operation): void {
        this.values.clear();
        this.globals.clear();
        if (is<Transfer>(operation)) this.transfer(rows, operation);
        else if (is<Compute>(operation)) this.compute(rows, operation);
        else if (is<Build>(operation)) this.build(rows, operation);
        else if (is<Parts>(operation)) {
            this.taken(partsOf(operation));
            if (is<Split>(operation)) this.operand(rows, operation.at);
        }
        else if (is<Call>(operation)) {
            const target = operation.target;
            if (is<ValueTarget>(target)) this.taken(target.callee);
            this.list(rows, operation.inputs);
        } else this.control(rows, operation);
    }

    private taken(this: mut<Operands>, value: Taken): void {
        if (is<Id<Constant>>(value)) this.values.append(value);
    }

    private list(this: mut<Operands>, rows: BodyRows, values: Run<Taken>): void {
        for (let position: uint32 = 0; position < values.count; position += 1) this.taken(rows.taken.at(rows.pool.at(values, position)));
    }

    private place(this: mut<Operands>, rows: BodyRows, id: PlaceId): void {
        const root = rows.places.at(id).root;
        if (!is<Id<Slot>>(root)) this.globals.append(root);
    }

    private operand(this: mut<Operands>, rows: BodyRows, value: Operand): void {
        if (is<Id<Constant>>(value)) this.values.append(value);
        else this.place(rows, value);
    }

    private transfer(this: mut<Operands>, rows: BodyRows, operation: Transfer): void {
        if (is<Copy>(operation)) this.place(rows, operation.place);
        else if (is<Move>(operation)) this.place(rows, operation.place);
        else if (is<Borrow>(operation)) this.place(rows, operation.place);
        // A held place is not read.
        else if (is<Pin>(operation) || is<Unpin>(operation)) return;
        else {
            this.place(rows, operation.place);
            this.taken(operation.value);
        }
    }

    private compute(this: mut<Operands>, rows: BodyRows, operation: Compute): void {
        if (is<Arithmetic>(operation)) {
            this.operand(rows, operation.left);
            this.operand(rows, operation.right);
        } else if (is<Compare>(operation)) {
            this.operand(rows, operation.left);
            this.operand(rows, operation.right);
        } else if (is<OpenCompute>(operation)) {
            this.operand(rows, operation.left);
            if (operation.right !== null) this.operand(rows, operation.right);
        } else if (is<Bound>(operation)) {
            this.operand(rows, operation.index);
            this.operand(rows, operation.length);
        } else if (is<Unary>(operation)) this.operand(rows, operation.operand);
        else if (is<Not>(operation)) this.operand(rows, operation.operand);
        else if (is<Convert>(operation)) this.operand(rows, operation.operand);
        else if (is<Test>(operation)) this.place(rows, operation.place);
        else if (is<Find>(operation)) {
            this.place(rows, operation.map);
            this.operand(rows, operation.key);
        }
    }

    private build(this: mut<Operands>, rows: BodyRows, operation: Build): void {
        if (is<ArrayBuild>(operation)) this.list(rows, operation.elements);
        else if (is<Join>(operation)) this.list(rows, operation.parts);
        else if (is<ClosureBuild>(operation)) {
            const captures = operation.captures;
            for (let position: uint32 = 0; position < captures.count; position += 1) {
                this.taken(rows.captures.at(rows.pool.at(captures, position)).value);
            }
        } else if (is<InterfaceBuild>(operation)) this.taken(operation.value);
        else if (is<Widen>(operation)) this.taken(operation.value);
    }

    private control(this: mut<Operands>, rows: BodyRows, operation: Control): void {
        if (is<Await>(operation)) this.taken(operation.task);
        else if (is<Yield>(operation)) this.taken(operation.value);
        else if (is<Choose>(operation)) this.operand(rows, operation.test);
        else if (is<Leave>(operation)) {
            const exit = operation.exit;
            if (is<ThrowExit>(exit)) this.taken(exit.error);
        }
    }
}
