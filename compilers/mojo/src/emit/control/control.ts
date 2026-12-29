import { IdList } from "@base/identity/list";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Block } from "../../tree/block.js";
import { Binary, Choice, Reference, Unary } from "../../tree/expression.js";
import { intrinsicStaticString } from "../../tree/intrinsic.js";
import { TextLiteral, TruthLiteral } from "../../tree/literal.js";
import { operatorAnd, operatorEqual, operatorNot, operatorNotEqual, operatorOr } from "../../tree/operator.js";
import {
    Capturing,
    Destructure,
    Evaluate,
    If,
    Inferred,
    type Jump,
    jumpBreak,
    type Statement,
    Variable,
    While,
} from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { binary, type ExpressionId, invoke1, truth, unary } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function negated(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    const row = tree.expressions.at(value);
    if (is<TruthLiteral>(row)) {
        return truth(tree, !row.value);
    }
    if (is<Unary>(row) && row.operator.same(operatorNot)) {
        return row.operand;
    }
    if (is<Binary>(row)) {
        if (row.operator.same(operatorEqual)) {
            return binary(tree, operatorNotEqual, row.left, row.right);
        }
        if (row.operator.same(operatorNotEqual)) {
            return binary(tree, operatorEqual, row.left, row.right);
        }
    }
    return unary(tree, operatorNot, value);
}

// Two texts that are written in the program have no common type of their own.
function typedText(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    if (!is<TextLiteral>(tree.expressions.at(value))) {
        return value;
    }
    const type = tree.expressions.add(intrinsicStaticString);
    return invoke1(tree, type, value);
}

// A branch whose blocks are values. A number that is a literal has its type already.
export function choice(tree: mut<Tree>, test: ExpressionId, yes: ExpressionId, no: ExpressionId): ExpressionId {
    const first = tree.expressions.at(yes);
    const second = tree.expressions.at(no);
    if (is<TruthLiteral>(second) && !second.value) {
        return binary(tree, operatorAnd, test, yes);
    }
    if (is<TruthLiteral>(first) && first.value) {
        return binary(tree, operatorOr, test, no);
    }
    const value = is<TextLiteral>(second) ? typedText(tree, yes) : yes;
    return tree.expressions.add(new Choice(test, value, no));
}

// if True: …, for a test whose answer the type gives. Its block keeps the names inside apart, and Mojo sees that it always runs.
function certain(tree: mut<Tree>, statements: IdList<Statement>): Statement | null {
    let scope = false;
    for (let i: uint32 = 0; i < statements.count(); i += 1) {
        const row = tree.statementAt(statements.at(i));
        if (is<Variable | Inferred | Destructure | Capturing>(row)) {
            scope = true;
        }
    }
    if (!scope) {
        return null;
    }
    const test = truth(tree, true);
    const block = tree.block(statements);
    return new If(test, block, null);
}

// The block of an `else`. A test that always holds needs no `if` there.
function otherwise(tree: mut<Tree>, no: IdList<Statement>): Block {
    const only = no.count() === 1 ? tree.statementAt(no.at(0)) : null;
    if (only === null || !is<If>(only)) {
        return tree.block(no);
    }
    const test = tree.expressions.at(only.test);
    return is<TruthLiteral>(test) && test.value ? only.yes : tree.block(no);
}

export function discardTest(frame: mut<Frame>, test: ExpressionId): void {
    const row = frame.link.tree.expressions.at(test);
    if (!is<TruthLiteral | Reference>(row)) {
        frame.statement(new Evaluate(test, false));
    }
}

export function branch(frame: mut<Frame>, test: ExpressionId, yes: IdList<Statement>, no: IdList<Statement>): void {
    const known = frame.link.tree.expressions.at(test);
    if (is<TruthLiteral>(known)) {
        const selected: borrow<IdList<Statement>> = known.value ? yes : no;
        const one = certain(frame.link.tree, selected);
        if (one === null) {
            frame.includeAll(selected);
        } else {
            frame.statement(one);
        }
        return;
    }
    if (yes.count() === 0 && no.count() === 0) {
        return discardTest(frame, test);
    }
    if (yes.count() === 0) {
        const other = negated(frame.link.tree, test);
        const block = frame.link.tree.block(no);
        return frame.statement(new If(other, block, null));
    }
    const first = frame.link.tree.block(yes);
    const second = no.count() === 0 ? null : otherwise(frame.link.tree, no);
    frame.statement(new If(test, first, second));
}

// The test of a body that begins with leaving the loop.
function headTest(tree: mut<Tree>, body: IdList<Statement>): ExpressionId | null {
    if (body.count() === 0) {
        return null;
    }
    const row = tree.statementAt(body.at(0));
    if (!is<If>(row) || row.no !== null || row.yes.count !== 1) {
        return null;
    }
    const inside = tree.statement(row.yes, 0);
    return is<Jump>(inside) && inside.same(jumpBreak) ? negated(tree, row.test) : null;
}

export function repeat(frame: mut<Frame>, body: IdList<Statement>, header: boolean): void {
    const test = header ? headTest(frame.link.tree, body) : null;
    let rest = new IdList<Statement>();
    for (let position: uint32 = test === null ? 0 : 1; position < body.count(); position += 1) {
        rest.append(body.at(position));
    }
    const block = frame.link.tree.block(rest);
    frame.statement(new While(test, block));
}
