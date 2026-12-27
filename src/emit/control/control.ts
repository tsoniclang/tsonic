import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { LoopId, LoopMark } from "@core/storage/marks";
import type { BodyRows } from "@core/bodies/body";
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

// The private slots of Core's traversal carry the whole loan and the index. A user-written
// counted loop has no such slots. A packed list can have spare capacity outside its length.
class Walk implements ImplicitlyCopyable {
    readonly list: SlotId;
    readonly item: SlotId;
    readonly round: Block;
    readonly setup: uint32;

    constructor(list: SlotId, item: SlotId, round: Block, setup: uint32) {
        this.list = list;
        this.item = item;
        this.round = round;
        this.setup = setup;
    }
}

function numberIs(source: Source, id: ConstantId, value: uint32): boolean {
    const row = source.program.rows.constants.at(id);
    return is<ScalarConstant>(row) && row.value.bits.high === 0 && row.value.bits.low === value;
}

function uses(rows: BodyRows, operand: Operand, slot: SlotId): boolean {
    if (!is<Id<Place>>(operand)) return false;
    const root = wholeSlot(rows.places.at(operand));
    return root !== null && root.same(slot);
}

function unitStep(source: Source, loop: Loop, index: SlotId): boolean {
    const rows: borrow<BodyRows> = source.code.body.rows;
    const scope = rows.operations.at(rows.operation(loop.step, 0)).operation;
    if (!is<Scope>(scope) || scope.body.count !== 2) return false;
    const add = rows.operations.at(rows.operation(scope.body, 0)).operation;
    const write = rows.operations.at(rows.operation(scope.body, 1)).operation;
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
    const rows: borrow<BodyRows> = source.code.body.rows;
    const scope = rows.operations.at(rows.operation(loop.step, 0)).operation;
    if (!is<Scope>(scope) || scope.body.count < 2) return false;
    const last = scope.body.count - 1;
    const write = rows.operations.at(rows.operation(scope.body, last)).operation;
    const add = rows.operations.at(rows.operation(scope.body, last - 1)).operation;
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

function traversal(source: Source, homes: Homes, block: Block, loop: Loop): Walk | null {
    const rows: borrow<BodyRows> = source.code.body.rows;
    if (loop.body.count !== 1 || loop.step.count !== 1) return null;
    const scope = rows.operations.at(rows.operation(loop.body, 0)).operation;
    if (!is<Scope>(scope) || scope.body.count < 4) return null;
    const round = scope.body;
    const compare = rows.operations.at(rows.operation(round, 0)).operation;
    const leave = rows.operations.at(rows.operation(round, 1)).operation;
    const read = rows.operations.at(rows.operation(round, 2)).operation;
    const write = rows.operations.at(rows.operation(round, 3)).operation;
    if (!is<Compare>(compare) || !is<Choose>(leave) || !is<Borrow>(read) || !is<Write>(write)) return null;
    const place = rows.places.at(read.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || !isLoop(source.slot(root)) || !source.slot(root).content.read()) return null;
    if (place.steps.count !== 2 || !is<TargetStep>(rows.steps.at(rows.pool.at(place.steps, 0)))) return null;
    const element = rows.steps.at(rows.pool.at(place.steps, 1));
    if (!is<ElementStep>(element) || element.bound !== null || !read.access.read()) return null;
    const index = element.index;
    if (!is<Id<Slot>>(index) || !isLoop(source.slot(index))) return null;
    const start = rows.operations.at(rows.operation(block, block.count - 2)).operation;
    if (!is<Write>(start) || !uses(rows, start.place, index)) return null;
    const zero = start.value;
    if (is<Id<Slot>>(zero) || !numberIs(source, zero, 0) || !unitStep(source, loop, index)) return null;
    if (!compare.relation.same(relationLess) || !uses(rows, compare.left, index)) return null;
    const limit = compare.right;
    const item = wholeSlot(rows.places.at(write.place));
    if (item === null || source.addressed(item) || source.boxed(item) || source.addressed(read.result)) return null;
    const from = write.value;
    if (!is<Id<Slot>>(from) || !from.same(read.result) || !homes.receiver(item).same(item)) return null;
    const home = homes.at(item);
    if (home === null || !home.constant || source.named(item) !== null || source.lent(item)) return null;
    const shape = source.layout.shapes.at(source.slot(root).type);
    if (is<ArrayShape>(shape) && !shape.half && !is<Id<Place>>(limit) && numberIs(source, limit, shape.length)) {
        return new Walk(root, item, round, 1);
    }
    if (!is<ListShape>(shape) || shape.packed || block.count < 6) return null;
    const length = rows.operations.at(rows.operation(block, block.count - 4)).operation;
    if (!is<Call>(length)) return null;
    const target = length.target;
    if (!is<BuiltInTarget>(target) || !target.operation.same(builtCount)) return null;
    const store = rows.operations.at(rows.operation(block, block.count - 3)).operation;
    if (!is<Write>(store)) return null;
    const count = wholeSlot(rows.places.at(store.place));
    if (count === null || !isLoop(source.slot(count)) || !uses(rows, limit, count)) return null;
    return new Walk(root, item, round, 4);
}

// Select the whole traversal before emitting its setup. The round remains a normal scope,
// including every release, break and continue after the element binding.
export class Walks {
    private skip: Uint32Vector;
    private lists: Uint32Vector;
    private items: Uint32Vector;

    constructor(source: Source, homes: Homes) {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const count = rows.loops.count();
        const allOperations = rows.operations.count();
        this.skip = zeros(count === 0 ? 0 : allOperations);
        this.lists = zeros(count);
        this.items = zeros(count);
        if (count === 0) return;
        for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
            const scope = rows.operations.at(id).operation;
            if (!is<Scope>(scope) || scope.body.count < 3) continue;
            const block = scope.body;
            const last = block.count - 1;
            const loop = rows.operations.at(rows.operation(block, last)).operation;
            if (!is<Loop>(loop)) continue;
            const walk = traversal(source, homes, block, loop);
            if (walk === null) continue;
            this.lists.replace(loop.mark.position, walk.list.position + 1);
            this.items.replace(loop.mark.position, walk.item.position);
            for (let i = last - walk.setup; i < last; i += 1) this.skip.replace(rows.operation(block, i).position, 1);
            for (let i: uint32 = 0; i < 4; i += 1) this.skip.replace(rows.operation(walk.round, i).position, 1);
        }
    }

    omitted(id: OperationId): boolean { return this.skip.count() !== 0 && this.skip.at(id.position) !== 0; }

    begin(frame: mut<Frame>, source: Source, loop: LoopId): Constant | null {
        const row = this.lists.at(loop.position);
        if (row === 0) return null;
        const item = new Id<Slot>(this.items.at(loop.position));
        const binding = frame.link.tree.bindings.add(new Binding(source.name(item)));
        frame.settle(binding);
        const value = reference(frame.link.tree, binding);
        frame.storage.place(item, value);
        return new Constant(binding, frame.storage.home(new Id<Slot>(row - 1)));
    }
}
