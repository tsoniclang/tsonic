import type { OperationId } from "@core/operations/operation";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { move, type mut, type owned, type uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { Assign, type Expression } from "../../tree/expression.js";
import { Evaluate, type Statement, Variable } from "../../tree/statement.js";
import { branch, choice } from "./control.js";
import { type ExpressionId, reference } from "../frame/expression.js";
import { Frame } from "../frame/frame.js";
import type { Tree } from "../../tree/tree.js";

// A block that is complete: its statements, and the parts of the value that a branch ends with.
export class Part {
    statements: IdList<Statement>;
    values: IdList<Expression>;

    constructor(statements: owned<IdList<Statement>>, values: owned<IdList<Expression>>) {
        this.statements = move(statements);
        this.values = move(values);
    }
}

// The first half of a choice while the writer is entering its next alternative.
export class Alternative {
    readonly id: OperationId;
    readonly test: ExpressionId;
    yes: Part;
    readonly mark: uint32;
    readonly cases: uint32;

    constructor(id: OperationId, test: ExpressionId, yes: owned<Part>, mark: uint32, cases: uint32) {
        this.id = id;
        this.test = test;
        this.yes = move(yes);
        this.mark = mark;
        this.cases = cases;
    }
}

// The block that ends here: its statements and its open expressions.
export function ended(frame: mut<Frame>): Part {
    let values = new IdList<Expression>();
    while (frame.pending() !== 0) {
        values.append(frame.pop());
    }
    values.reverse();
    const statements = frame.leave();
    return new Part(move(statements), move(values));
}

function variable(frame: mut<Frame>): ExpressionId {
    const binding = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(binding, null));
    frame.settle(binding);
    return reference(frame.link.tree, binding);
}

function store(tree: mut<Tree>, target: ExpressionId, value: ExpressionId): Id<Statement> {
    const row = tree.expressions.add(new Assign(target, value));
    return tree.addStatement(new Evaluate(row));
}

// The values of a `try` block for the code after it. `bindings` is the number of those that were there before the block.
// A value that uses a later one gets a variable, which is assigned at the end of the block.
export function delivered(frame: mut<Frame>, body: mut<Part>, bindings: uint32): IdList<Expression> {
    let results = new IdList<Expression>();
    for (let position: uint32 = 0; position < body.values.count(); position += 1) {
        const value = body.values.at(position);
        if (frame.outlives(value, bindings)) {
            results.append(value);
            continue;
        }
        const target = variable(frame);
        const row = store(frame.link.tree, target, value);
        body.statements.append(row);
        results.append(target);
    }
    return move(results);
}

// A branch with the values of its sides. Without statements it is an expression.
export function merge(frame: mut<Frame>, test: ExpressionId, yes: mut<Part>, no: mut<Part>, cases: uint32): void {
    const count = yes.values.count();
    const other = no.values.count();
    if (count === 0 && other === 0) {
        branch(frame, test, yes.statements, no.statements, cases);
        return;
    }
    if (count === other && yes.statements.count() === 0 && no.statements.count() === 0) {
        const again = count === 1 ? test : frame.keep(test, null);
        for (let position: uint32 = 0; position < count; position += 1) {
            const value = choice(frame.link.tree, again, yes.values.at(position), no.values.at(position));
            frame.push(value);
        }
        return;
    }
    // A side that does not end here has no values.
    let results = new IdList<Expression>();
    for (let position: uint32 = 0; position < count || position < other; position += 1) {
        const target = variable(frame);
        if (position < count) {
            yes.statements.append(store(frame.link.tree, target, yes.values.at(position)));
        }
        if (position < other) {
            no.statements.append(store(frame.link.tree, target, no.values.at(position)));
        }
        results.append(target);
    }
    branch(frame, test, yes.statements, no.statements, cases);
    for (let position: uint32 = 0; position < results.count(); position += 1) {
        frame.push(results.at(position));
    }
}
