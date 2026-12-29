import type { Builder } from "../../core/bodies/builder.js";
import { type Construct, type ExpressionKind, Prefix } from "../../core/bodies/expressions.js";
import { Child, type OpenQuotation, type OpenScalar, Pause } from "../../core/bodies/links.js";
import { Evaluate, type StatementKind } from "../../core/bodies/statements.js";
import {
    Check,
    Complete,
    Close,
    type ExpressionRef,
    type Point,
    Resume,
    type StatementRef,
    Suspend,
} from "../../core/bodies/structure.js";
import type { Target } from "../../core/operations/call.js";
import type { Origin } from "../../core/storage/origin.js";
import { Error, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import { ownedPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";

// The consumer supplies the take point after preparing its inputs.
class Result implements ImplicitlyCopyable {
    readonly expression: ExpressionRef;
    readonly mode: PassingMode;
    readonly decision: Point | null;
    convert: Point | null;

    constructor(expression: ExpressionRef, mode: PassingMode, decision: Point | null) {
        this.expression = expression;
        this.mode = mode;
        this.decision = decision;
        this.convert = null;
    }
}

class Open {
    readonly statement: StatementRef;
    readonly expression: ExpressionRef | null;
    values: List<Result>;
    branches: List<StatementRef>;
    bounds: Point | null;
    input: uint32;
    step: uint32;

    constructor(statement: StatementRef, expression: ExpressionRef | null) {
        this.statement = statement;
        this.expression = expression;
        this.values = createList<Result>();
        this.branches = createList<StatementRef>();
        this.bounds = null;
        this.input = 0;
        this.step = 0;
    }

    check(): void {
        if (this.input !== rowCount(this.values) || this.step !== rowCount(this.branches)) {
            throw new Error("Unattached children of a lowered occurrence");
        }
    }
}

export class Occurrences {
    private stack: List<Open>;

    constructor() {
        this.stack = createList<Open>();
    }

    private top(): uint32 {
        const count = rowCount(this.stack);
        if (count === 0) {
            throw new Error("No open typed occurrence");
        }
        return count - 1;
    }

    statement(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin): StatementRef {
        const id = builder.statement(origin);
        appendRow(this.stack, new Open(id, null));
        return id;
    }

    enclosing(): StatementRef {
        return rowAt(this.stack, this.top()).statement;
    }

    expression(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin, type: TypeId): ExpressionRef {
        const statement = this.enclosing();
        const id = builder.expression(origin, type);
        appendRow(this.stack, new Open(statement, id));
        return id;
    }

    wrap(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin, type: TypeId): void {
        const top = this.top();
        const parent = rowAt(this.stack, top);
        if (parent.input >= rowCount(parent.values)) {
            throw new Error("Missing implicit call argument");
        }
        const input = popRow(editRow(this.stack, top).values);
        this.expression(builder, origin, type);
        const call = this.top();
        appendRow(editRow(this.stack, call).values, input);
    }

    remaining(): uint32 {
        const current = rowAt(this.stack, this.top());
        return rowCount(current.values) - current.input;
    }

    interrupted(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin, neverType: TypeId): void {
        const count = this.remaining();
        if (count > 1) {
            const top = this.top();
            let parent = editRow(this.stack, top);
            let inputs = createList<Result>();
            while (parent.input < rowCount(parent.values)) {
                appendRow(inputs, rowAt(parent.values, parent.input));
                parent.input += 1;
            }
            this.expression(builder, origin, neverType);
            const prefix = this.top();
            editRow(this.stack, prefix).values = move(inputs);
            this.stopExpression(builder, ownedPassing);
        }
        const value = this.child(builder.point(new Complete()));
        this.endStatement(builder, new Evaluate<Child>(value));
    }

    stopConstruction(
        this: mut<Occurrences>,
        builder: mut<Builder>,
        origin: Origin,
        type: TypeId,
        installed: owned<Construct<Child>>,
        mode: PassingMode,
    ): void {
        if (this.remaining() !== 1) {
            throw new Error("Expected one interrupted list operand");
        }
        const current = this.top();
        const last = popRow(editRow(this.stack, current).values);
        this.endExpression(builder, move(installed), ownedPassing, null);
        this.wrap(builder, origin, type);
        const prefix = this.top();
        appendRow(editRow(this.stack, prefix).values, last);
        this.stopExpression(builder, mode);
    }

    stopExpression(this: mut<Occurrences>, builder: mut<Builder>, mode: PassingMode): void {
        const count = this.remaining();
        if (count === 0) {
            throw new Error("Interrupted evaluation has no input");
        }
        const take = builder.point(new Complete());
        const effects = this.children(count - 1, take);
        const result = this.child(take);
        this.endExpression(builder, new Prefix<Child>(move(effects), result), mode, null);
    }

    testEffect(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin): void {
        if (this.remaining() !== 1) {
            throw new Error("Expected the test alone");
        }
        const top = this.top();
        const input = popRow(editRow(this.stack, top).values);
        this.statement(builder, origin);
        const point = builder.point(new Complete());
        const value = new Child(input.expression, input.mode, point, null, input.convert);
        this.endStatement(builder, new Evaluate<Child>(value));
    }

    decision(): Point {
        const current = rowAt(this.stack, this.top());
        const point = rowAt(current.values, current.input).decision;
        if (point === null) {
            throw new Error("A selecting test needs a decision");
        }
        return point;
    }

    bounds(this: mut<Occurrences>, builder: mut<Builder>): Point {
        const top = this.top();
        let current = editRow(this.stack, top);
        const existing = current.bounds;
        if (existing !== null) {
            return existing;
        }
        const check = builder.point(new Check());
        current.bounds = check;
        return check;
    }

    convert(this: mut<Occurrences>, point: Point): void {
        const top = this.top();
        let current = editRow(this.stack, top);
        const count = rowCount(current.values);
        if (count <= current.input) {
            throw new Error("No completed input to convert");
        }
        let last = editRow(current.values, count - 1);
        if (last.convert !== null) {
            throw new Error("Input already converted");
        }
        last.convert = point;
    }

    child(this: mut<Occurrences>, take: Point): Child {
        const top = this.top();
        let current = editRow(this.stack, top);
        const index = current.input;
        current.input += 1;
        const value = rowAt(current.values, index);
        return new Child(value.expression, value.mode, take, value.decision, value.convert);
    }

    children(this: mut<Occurrences>, count: uint32, take: Point): List<Child> {
        let values = createList<Child>();
        for (let i: uint32 = 0; i < count; i += 1) {
            appendRow(values, this.child(take));
        }
        return move(values);
    }

    branch(this: mut<Occurrences>): StatementRef {
        const top = this.top();
        let current = editRow(this.stack, top);
        const index = current.step;
        current.step += 1;
        return rowAt(current.branches, index);
    }

    sequence(this: mut<Occurrences>): List<StatementRef> {
        const top = this.top();
        let current = editRow(this.stack, top);
        let children = createList<StatementRef>();
        while (current.step < rowCount(current.branches)) {
            appendRow(children, rowAt(current.branches, current.step));
            current.step += 1;
        }
        return move(children);
    }

    endExpression(
        this: mut<Occurrences>,
        builder: mut<Builder>,
        kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation>,
        mode: PassingMode,
        decision: Point | null,
    ): void {
        const current = popRow(this.stack);
        current.check();
        const id = current.expression;
        if (id === null) {
            throw new Error("Expected an open expression");
        }
        builder.endExpression(id, move(kind));
        const parent = this.top();
        appendRow(editRow(this.stack, parent).values, new Result(id, mode, decision));
    }

    endStatement(this: mut<Occurrences>, builder: mut<Builder>, kind: owned<StatementKind<Child, Pause, Point>>): void {
        const current = popRow(this.stack);
        current.check();
        if (current.expression !== null) {
            throw new Error("Expected an open statement");
        }
        builder.endStatement(current.statement, move(kind));
        if (rowCount(this.stack) !== 0) {
            const parent = this.top();
            appendRow(editRow(this.stack, parent).branches, current.statement);
        }
    }
}

export function pause(builder: mut<Builder>): Pause {
    const suspend = builder.point(new Suspend());
    const resume = builder.point(new Resume());
    return new Pause(suspend, resume, builder.point(new Close()));
}
