import { Id } from "../base/id.js";
import { Slot } from "../core/slot.js";
import type { Block } from "../core/block.js";
import type { Taken } from "../core/place.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../platform/list.js";
import { ownedPassing, type PassingMode } from "../types/type-rows.js";
import { Scalar, truth } from "../types/value.js";
import type { TypedRows } from "../typing/body.js";
import { Building, Projection, Transfer, Calculation, Choice, Comparison, Conversion, DefaultObject,
    DirectCall, type ExpressionId, Negation, Read, ShortCircuit, type TypedExpression, UnaryCalculation } from "../typing/expressions.js";
import { emptyObject } from "./construction.js";
import { named, projected, rootOf } from "./places.js";
import { deliver, explicit, read } from "./transfers.js";
import { invoke } from "./calls.js";
import { Fork } from "./conditions.js";
import type { Frame } from "./frame.js";
import { binary, unary } from "./operators.js";
import { constant } from "./values.js";

class Visit implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly mode: PassingMode | null;

    constructor(id: ExpressionId, mode: PassingMode | null) {
        this.id = id;
        this.mode = mode;
    }
}

class Finish implements ImplicitlyCopyable {
    readonly visit: Visit;

    constructor(visit: Visit) { this.visit = visit; }
}

class Arm implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly fork: Fork;
    readonly yes: Block | null;

    constructor(visit: Visit, fork: Fork, yes: Block | null) {
        this.visit = visit;
        this.fork = fork;
        this.yes = yes;
    }
}

class Project implements ImplicitlyCopyable {
    readonly visit: Visit;
    readonly leaf: ExpressionId;
    readonly transfer: Transfer | null;

    constructor(visit: Visit, leaf: ExpressionId, transfer: Transfer | null) {
        this.visit = visit;
        this.leaf = leaf;
        this.transfer = transfer;
    }

    finish(frame: mut<Frame>, rows: TypedRows, root: Taken | null): Taken | null {
        if (!is<Id<Slot>>(root)) return root;
        const place = projected(frame, rows, this.leaf, root, false);
        const node = rows.expressions.at(this.leaf).node;
        const transfer = this.transfer;
        if (transfer !== null) {
            const result = explicit(frame, node, place, transfer.moving);
            return deliver(frame, node, result, this.visit.mode);
        }
        const mode = this.visit.mode;
        if (mode === null) throw new Error("A named place needs an access");
        return read(frame, node, place, mode);
    }
}

type Task = Visit | Finish | Arm | Project;

// A completed expression leaves one value on the stack, including a null for void or no return.
class Expressions {
    private pending: List<Task>;
    private values: List<Taken | null>;

    constructor() {
        this.pending = createList<Task>();
        this.values = createList<Taken | null>();
    }

    private push(this: mut<Expressions>, task: Task): void { appendRow(this.pending, task); }
    private put(this: mut<Expressions>, value: Taken | null): void { appendRow(this.values, value); }

    private visit(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        if (!frame.admit(row.node)) return;
        const op = row.meaning;
        if (is<Scalar>(op) || is<string>(op)) {
            this.put(constant(frame, row.type, op));
            return;
        }
        if (is<DefaultObject>(op)) {
            const result = emptyObject(frame, row);
            this.put(deliver(frame, row.node, result, visit.mode));
            return;
        }
        if (is<Read | Building | Projection | Transfer>(op)) {
            const leaf = is<Transfer>(op) ? op.operand : visit.id;
            const root = rootOf(rows, leaf);
            const project = new Project(visit, leaf, is<Transfer>(op) ? op : null);
            const slot = named(frame, rows, root);
            if (slot !== null) this.put(project.finish(frame, rows, slot));
            else {
                this.push(project);
                this.push(new Visit(root, null));
            }
            return;
        }
        this.push(new Finish(visit));
        if (is<DirectCall>(op)) {
            for (let i: uint32 = op.count; i > 0; i -= 1) {
                const mode = frame.targets.access(op.target, i - 1);
                this.push(new Visit(rows.argument(op, i - 1), mode));
            }
        } else if (is<Choice>(op)) this.push(new Visit(op.test, ownedPassing));
        else if (is<ShortCircuit>(op)) this.push(new Visit(op.left, ownedPassing));
        else if (is<Calculation>(op)) this.pair(op.left, op.right);
        else if (is<Comparison>(op)) this.pair(op.left, op.right);
        else if (is<Conversion>(op)) this.push(new Visit(op.operand, ownedPassing));
        else if (is<UnaryCalculation>(op)) this.push(new Visit(op.operand, ownedPassing));
        else if (is<Negation>(op)) this.push(new Visit(op.operand, ownedPassing));
        else throw new Error("Fault in a checked body");
    }

    private pair(this: mut<Expressions>, left: ExpressionId, right: ExpressionId): void {
        this.push(new Visit(right, ownedPassing));
        this.push(new Visit(left, ownedPassing));
    }

    private arm(this: mut<Expressions>, frame: mut<Frame>, row: TypedExpression, task: Arm): void {
        frame.arm();
        this.push(task);
        const first = task.yes === null;
        const child = first ? task.fork.yes : task.fork.no;
        if (child === null) this.put(constant(frame, row.type, truth(first)));
        else this.push(new Visit(child, task.fork.mode));
    }

    private finish(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        const op = row.meaning;
        let value: Taken | null = null;
        if (is<DirectCall>(op)) {
            value = invoke(frame, row, op, this.values);
        } else if (is<Choice | ShortCircuit>(op)) {
            const fork = Fork.begin(frame, rows, row, popRow(this.values), visit.mode);
            this.arm(frame, row, new Arm(visit, fork, null));
            return;
        } else if (is<Comparison | Calculation>(op)) {
            const right = popRow(this.values);
            value = binary(frame, row, popRow(this.values), right);
        } else {
            value = unary(frame, row, popRow(this.values));
        }
        this.put(deliver(frame, row.node, value, visit.mode));
    }

    private joined(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Arm): void {
        const row = rows.expressions.at(task.visit.id);
        const block = task.fork.arm(frame, row, popRow(this.values));
        const yes = task.yes;
        if (yes === null) {
            this.arm(frame, row, new Arm(task.visit, task.fork, block));
            return;
        }
        const result = task.fork.finish(frame, row, yes, block);
        this.put(deliver(frame, row.node, result, task.visit.mode));
    }

    run(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
        this.push(new Visit(id, mode));
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Visit>(task)) this.visit(frame, rows, task);
            else if (is<Finish>(task)) this.finish(frame, rows, task.visit);
            else if (is<Project>(task)) {
                const root = popRow(this.values);
                this.put(task.finish(frame, rows, root));
            }
            else this.joined(frame, rows, task);
            if (frame.stopped()) return null;
        }
        if (rowCount(this.values) !== 1) throw new Error("Unexpected number of expression results");
        return popRow(this.values);
    }
}

export function expression(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    return granted(frame, rows, id, ownedPassing);
}

export function granted(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
    let work = new Expressions();
    return work.run(frame, rows, id, mode);
}
