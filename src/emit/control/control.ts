import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { LoopId, LoopMark } from "@core/storage/marks";
import type { Body } from "@core/bodies/body";
import type { Block } from "@core/storage/block";
import type { OperationId } from "@core/operations/operation";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Loop, Scope, Choose } from "@core/operations/control";
import { Arithmetic, Compare } from "@core/operations/compute";
import { Borrow, Write } from "@core/operations/transfer";
import { type ConstantId, ScalarConstant } from "@core/storage/constant";
import { opAdd } from "@syntax/tokens/operators";
import { relationLess } from "@types/domains/operators";
import { ElementStep, type Operand, type Place, TargetStep } from "@core/storage/place";
import { domainInt32, domainUInt32 } from "@names/declarations/standard";
import { isLoop, type Slot, type SlotId } from "@core/storage/slot";
import { builtCount } from "@types/builtins/operations";
import { ArrayShape, ListShape } from "../../layout/model/shape.js";
import { wholeSlot } from "../../layout/model/place.js";
import type { Source } from "../frame/source.js";
import type { Homes } from "../slots/homes.js";
import { Binding } from "../../tree/binding.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { Label } from "../../tree/binding.js";
import { Assign, Binary, Choice, type Expression, Reference, Sequence, Unary } from "../../tree/expression.js";
import { IntegerLiteral, TruthLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorAnd, operatorBitOr, operatorEqual, operatorLess, operatorNot, operatorNotEqual, operatorOr, operatorShiftUnsigned } from "../../tree/operator.js";
import { Break, Constant, Continue, DoWhile, Evaluate, Group, If, Repeat, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { binary, type ExpressionId, reference, unary } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function negated(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    const row = tree.expressions.at(value);
    if (is<Unary>(row) && row.operator.same(operatorNot)) return row.operand;
    if (is<Binary>(row)) {
        if (row.operator.same(operatorEqual)) return binary(tree, operatorNotEqual, row.left, row.right);
        if (row.operator.same(operatorNotEqual)) return binary(tree, operatorEqual, row.left, row.right);
    }
    return unary(tree, operatorNot, value);
}

// A branch whose blocks are values.
export function choice(tree: mut<Tree>, test: ExpressionId, yes: ExpressionId, no: ExpressionId): ExpressionId {
    const first = tree.expressions.at(yes);
    const second = tree.expressions.at(no);
    if (is<TruthLiteral>(second) && !second.value) return binary(tree, operatorAnd, test, yes);
    if (is<TruthLiteral>(first) && first.value) return binary(tree, operatorOr, test, no);
    return tree.expressions.add(new Choice(test, yes, no));
}

export function branch(frame: mut<Frame>, test: ExpressionId, yes: IdList<Statement>, no: IdList<Statement>): void {
    if (yes.count() === 0 && no.count() === 0) {
        if (!frame.stable(test)) frame.statement(new Evaluate(test));
        return;
    }
    if (yes.count() === 0) {
        const other = negated(frame.link.tree, test);
        const block = frame.link.tree.block(no);
        frame.statement(new If(other, block, null));
        return;
    }
    const first = frame.link.tree.block(yes);
    const second = no.count() === 0 ? null : frame.link.tree.block(no);
    frame.statement(new If(test, first, second));
}

// The loops around the operation that is translated, and their labels.
export class Loops {
    private open: IdList<LoopMark>;
    // One more than the label, or zero.
    private outer: Uint32Vector;
    // The label around the body of a loop whose step is a statement.
    private inner: Uint32Vector;

    constructor(count: uint32) {
        this.open = new IdList<LoopMark>();
        this.outer = zeros(count);
        this.inner = zeros(count);
    }

    enter(this: mut<Loops>, loop: LoopId): void { this.open.append(loop); }
    leave(this: mut<Loops>): void { this.open.pop(); }

    // The body gets a label, and to go on with the loop is to leave the body.
    separate(this: mut<Loops>, tree: mut<Tree>, loop: LoopId): Id<Label> {
        const label = tree.labels.add(new Label());
        this.inner.replace(loop.position, label.position + 1);
        return label;
    }

    // Null if nothing needs the label.
    label(loop: LoopId): Id<Label> | null { return this.known(this.outer.at(loop.position)); }

    private known(value: uint32): Id<Label> | null { return value === 0 ? null : new Id<Label>(value - 1); }

    // No label is needed for the innermost loop.
    private target(this: mut<Loops>, tree: mut<Tree>, loop: LoopId): Id<Label> | null {
        if (this.open.at(this.open.count() - 1).same(loop)) return null;
        const known = this.label(loop);
        if (known !== null) return known;
        const label = tree.labels.add(new Label());
        this.outer.replace(loop.position, label.position + 1);
        return label;
    }

    leaving(this: mut<Loops>, tree: mut<Tree>, loop: LoopId): Break { return new Break(this.target(tree, loop)); }

    next(this: mut<Loops>, tree: mut<Tree>, loop: LoopId): Break | Continue {
        const body = this.known(this.inner.at(loop.position));
        return body === null ? new Continue(this.target(tree, loop)) : new Break(body);
    }
}

// The step as one expression, or null if it needs a statement.
export function stepValue(tree: mut<Tree>, step: IdList<Statement>): ExpressionId | null {
    let values = new IdList<Expression>();
    for (let position: uint32 = 0; position < step.count(); position += 1) {
        const row = tree.statementAt(step.at(position));
        if (!is<Evaluate>(row)) return null;
        values.append(row.value);
    }
    if (values.count() === 0) return null;
    if (values.count() === 1) return values.at(0);
    const run = tree.expressions.run(values);
    return tree.expressions.add(new Sequence(run));
}

// The test of a block that begins with leaving the loop.
export function headTest(tree: mut<Tree>, body: IdList<Statement>): ExpressionId | null {
    if (body.count() === 0) return null;
    const row = tree.statementAt(body.at(0));
    if (!is<If>(row) || row.no !== null || row.yes.count !== 1) return null;
    const inside = tree.statement(row.yes, 0);
    if (!is<Break>(inside) || inside.label !== null) return null;
    return negated(tree, row.test);
}

// The body without the statement that became the test.
export function afterTest(body: IdList<Statement>): IdList<Statement> {
    let rest = new IdList<Statement>();
    for (let position: uint32 = 1; position < body.count(); position += 1) rest.append(body.at(position));
    return move(rest);
}

export function repeat(frame: mut<Frame>, label: Id<Label> | null, test: ExpressionId | null, step: ExpressionId | null, body: IdList<Statement>): void {
    const block = frame.link.tree.block(body);
    frame.statement(new Repeat(label, test, step, block));
}

export function doWhile(frame: mut<Frame>, label: Id<Label> | null, body: IdList<Statement>, test: ExpressionId): void {
    const block = frame.link.tree.block(body);
    frame.statement(new DoWhile(label, block, test));
}

// The body under its label, and the step after it.
export function separated(tree: mut<Tree>, label: Id<Label>, body: IdList<Statement>, step: IdList<Statement>): IdList<Statement> {
    let result = new IdList<Statement>();
    const block = tree.block(body);
    result.append(tree.addStatement(new Group(label, block)));
    for (let position: uint32 = 0; position < step.count(); position += 1) result.append(step.at(position));
    return move(result);
}

function numberIs(source: Source, id: ConstantId, value: uint32): boolean {
    const row = source.program.value(id);
    return is<ScalarConstant>(row) && row.value.bits.high === 0 && row.value.bits.low === value;
}

function uses(rows: Body, operand: Operand, slot: SlotId): boolean {
    if (!is<Id<Place>>(operand)) return false;
    const root = wholeSlot(rows.place(operand));
    return root !== null && root.same(slot);
}

function unitStep(source: Source, loop: Loop, index: SlotId): boolean {
    const rows: borrow<Body> = source.code.body;
    const scope = rows.row(rows.operation(loop.step, 0)).operation;
    if (!is<Scope>(scope) || scope.body.count !== 2) return false;
    const add = rows.row(rows.operation(scope.body, 0)).operation;
    const write = rows.row(rows.operation(scope.body, 1)).operation;
    if (!is<Arithmetic>(add) || !add.operator.same(opAdd) || add.fails || !uses(rows, add.left, index)) return false;
    const one = add.right;
    if (is<Id<Place>>(one) || !numberIs(source, one, 1)) return false;
    if (!is<Write>(write) || !uses(rows, write.place, index)) return false;
    const result = write.value;
    return is<Id<Slot>>(result) && result.same(add.result);
}

// The local needs an initial write before its first test. The second write is the step.
export function unitCounter(source: Source, homes: Homes, loop: Loop): boolean {
    if (loop.step.count !== 1) return false;
    const rows: borrow<Body> = source.code.body;
    const scope = rows.row(rows.operation(loop.step, 0)).operation;
    if (!is<Scope>(scope) || scope.body.count < 2) return false;
    const last = scope.body.count - 1;
    const write = rows.row(rows.operation(scope.body, last)).operation;
    const add = rows.row(rows.operation(scope.body, last - 1)).operation;
    if (!is<Write>(write) || !is<Arithmetic>(add) || !add.operator.same(opAdd) || add.fails) return false;
    if (!add.domain.same(domainInt32) && !add.domain.same(domainUInt32)) return false;
    const value = write.value;
    if (!is<Id<Slot>>(value) || !value.same(add.result)) return false;
    return homes.counter(source, write.place);
}

// Both operands of a numeric comparison have the same domain. After i < n, i + 1 fits.
export function countedStep(tree: mut<Tree>, test: ExpressionId, step: ExpressionId): ExpressionId {
    const condition = tree.expressions.at(test);
    const write = tree.expressions.at(step);
    if (!is<Binary>(condition) || !condition.operator.same(operatorLess) || !is<Assign>(write)) return step;
    const checked = tree.expressions.at(condition.left);
    const target = tree.expressions.at(write.target);
    if (!is<Reference>(checked) || !is<Reference>(target) || !checked.binding.same(target.binding)) return step;
    const mask = tree.expressions.at(write.value);
    if (!is<Binary>(mask) || !(mask.operator.same(operatorBitOr) || mask.operator.same(operatorShiftUnsigned))) return step;
    const zero = tree.expressions.at(mask.right);
    if (!is<IntegerLiteral>(zero) || zero.magnitude !== 0) return step;
    const sum = tree.expressions.at(mask.left);
    if (!is<Binary>(sum) || !sum.operator.same(operatorAdd) || !sum.left.same(write.target)) return step;
    const one = tree.expressions.at(sum.right);
    if (!is<IntegerLiteral>(one) || one.negative || one.magnitude !== 1) return step;
    return tree.expressions.add(new Assign(write.target, mask.left));
}
