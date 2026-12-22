import type { Block } from "../core/block.js";
import type { Taken } from "../core/place.js";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../platform/list.js";
import { Scalar, truth } from "../types/value.js";
import type { TypedRows } from "../typing/body.js";
import { Calculation, Choice, Comparison, Conversion, DirectCall, type ExpressionId, Negation, Read,
    ShortCircuit, type TypedExpression, UnaryCalculation } from "../typing/expressions.js";
import { invoke, lends } from "./calls.js";
import { Fork } from "./conditions.js";
import type { Frame } from "./frame.js";
import { binary, unary } from "./operators.js";
import { argument, constant, read } from "./values.js";

class Visit implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly lend: boolean;

    constructor(id: ExpressionId, lend: boolean) {
        this.id = id;
        this.lend = lend;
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

type Task = Visit | Finish | Arm;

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
        if (is<Read>(op)) {
            const place = frame.place(op.local);
            this.put(read(frame, row.node, place, visit.lend));
            return;
        }
        this.push(new Finish(visit));
        if (is<DirectCall>(op)) {
            for (let i: uint32 = op.count; i > 0; i -= 1) {
                const lend = lends(frame, row, op, i - 1);
                this.push(new Visit(rows.argument(op, i - 1), lend));
            }
        } else if (is<Choice>(op)) this.push(new Visit(op.test, false));
        else if (is<ShortCircuit>(op)) this.push(new Visit(op.left, false));
        else if (is<Calculation>(op)) this.pair(op.left, op.right);
        else if (is<Comparison>(op)) this.pair(op.left, op.right);
        else if (is<Conversion>(op)) this.push(new Visit(op.operand, false));
        else if (is<UnaryCalculation>(op)) this.push(new Visit(op.operand, false));
        else if (is<Negation>(op)) this.push(new Visit(op.operand, false));
        else throw new Error("Fault in a checked body");
    }

    private pair(this: mut<Expressions>, left: ExpressionId, right: ExpressionId): void {
        this.push(new Visit(right, false));
        this.push(new Visit(left, false));
    }

    private arm(this: mut<Expressions>, frame: mut<Frame>, row: TypedExpression, task: Arm): void {
        frame.arm();
        this.push(task);
        const first = task.yes === null;
        const child = first ? task.fork.yes : task.fork.no;
        if (child === null) this.put(constant(frame, row.type, truth(first)));
        else this.push(new Visit(child, false));
    }

    private finish(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        const op = row.meaning;
        let value: Taken | null = null;
        if (is<DirectCall>(op)) {
            value = invoke(frame, row, op, this.values);
        } else if (is<Choice | ShortCircuit>(op)) {
            const fork = Fork.begin(frame, rows, row, popRow(this.values));
            this.arm(frame, row, new Arm(visit, fork, null));
            return;
        } else if (is<Comparison | Calculation>(op)) {
            const right = popRow(this.values);
            value = binary(frame, row, popRow(this.values), right);
        } else {
            value = unary(frame, row, popRow(this.values));
        }
        this.put(visit.lend ? argument(frame, row.node, value) : value);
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
        this.put(task.visit.lend ? argument(frame, row.node, result) : result);
    }

    run(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
        this.push(new Visit(id, false));
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Visit>(task)) this.visit(frame, rows, task);
            else if (is<Finish>(task)) this.finish(frame, rows, task.visit);
            else this.joined(frame, rows, task);
            if (frame.stopped()) return null;
        }
        if (rowCount(this.values) !== 1) throw new Error("Unexpected number of expression results");
        return popRow(this.values);
    }
}

export function expression(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    let work = new Expressions();
    return work.run(frame, rows, id);
}
