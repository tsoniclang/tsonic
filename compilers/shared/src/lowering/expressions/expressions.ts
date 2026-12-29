import { Call } from "../../core/operations/call.js";
import { Arena } from "../../base/identity/arena.js";
import { Background } from "../../core/operations/control.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Slot } from "../../core/storage/slot.js";
import { EvaluationTarget } from "../../core/operations/call.js";
import {
    AbsentConstant,
    CallableConstant,
    type Constant,
    TypeKeyConstant,
    StaticConstant,
} from "../../core/storage/constant.js";
import { Id } from "../../base/identity/id.js";
import { ModuleConstantKey } from "../../core/storage/key.js";
import { Place, type Step, type Taken } from "../../core/storage/place.js";
import { Run, type BodyPool } from "../../core/storage/run.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount } from "../../platform/list.js";
import {
    kindAbsence,
    kindNever,
    kindTask,
    kindVariable,
    kindApplication,
    kindString,
    kindUnion,
    kindVoid,
    kindSlice,
} from "../../types/domains/domains.js";
import { ownedPassing, readPassing, type PassingMode } from "../../types/rows/type-rows.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { compareIdentity, PlainSubject } from "../../types/domains/operators.js";
import { Scalar, truth } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    ArrayValue,
    ListSource,
    ListValue,
    RecordSource,
    RecordValue,
    ArrowValue,
    Awaiting,
    Building,
    Element,
    Joining,
    Present,
    Projection,
    QuotedRead,
    ResourceCall,
    Tested,
    View,
    Transfer,
    BoundCalculation,
    Calculation,
    Choice,
    Comparison,
    Conversion,
    DefaultObject,
    DirectCall,
    ErrorValue,
    type ExpressionId,
    FunctionReference,
    ModuleRead,
    Required,
    Negation,
    OpenCalculation,
    Read,
    IdentityRead,
    StaticRead,
    ShortCircuit,
    Shown,
    type TypedExpression,
    UnaryCalculation,
    ValueCall,
} from "../../typing/rows/expressions.js";
import { buildArray, Fill, leading, Snapshot } from "./arrays.js";
import { close } from "./closures.js";
import { presentArm, retained } from "./coalesce.js";
import { emptyObject, quotedInput } from "../frame/construction.js";
import { indexed, named, projected, rootOf, Segment } from "../places/places.js";
import { buildRecord, takeFields } from "./records.js";
import { deliver, read } from "../places/transfers.js";
import { argumentsOf, invoke, invokeValue, required } from "../calls/calls.js";
import { createError } from "../frame/errors.js";
import { Fork, predicate } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";
import { join, partsOf } from "../calls/joining.js";
import { show } from "../calls/interfaces.js";
import { binary, unary } from "../values/operators.js";
import { operate } from "./resources.js";
import { wait } from "./suspension.js";
import { converts, test, tested, widen } from "../places/unions.js";
import { constant, resultOfExpression, stored } from "../values/values.js";
import {
    Arm,
    Computed,
    ConvertInput,
    CopiedInput,
    Finish,
    IndexInput,
    JobInput,
    Project,
    scheduleIndices,
    Selection,
    type Task,
    Visit,
} from "./tasks.js";

// Objects are only looked at.
function compared(op: Comparison): PassingMode {
    const subject = op.subject;
    return is<PlainSubject>(subject) && subject.same(compareIdentity) ? readPassing : ownedPassing;
}

// The value of a constant local. The type of the local can be a union that has the type of the value as an arm.
function given(frame: mut<Frame>, row: TypedExpression, value: Scalar | string): Taken | null {
    const wide = frame.targets.kind(row.type).same(kindUnion);
    const type = wide ? frame.targets.primitive(is<string>(value) ? kindString : value.kind) : row.type;
    const id = constant(frame, type, value);
    return widen(frame, row, type, row.type, id);
}

// Whether the operand of a request has the value of this local from its initializer.
function answered(frame: Frame, rows: TypedRows, id: ExpressionId): boolean {
    if (!frame.fragment || !is<Read>(rows.expressions.at(id).meaning)) {
        return false;
    }
    return rows.known.constant(rows.expressions, id) !== null || rows.known.deferred(rows.expressions, id) !== null;
}

// A completed expression leaves one value on the stack, including a null for void or no return.
class Expressions {
    private segments: Arena<Segment>;
    private pending: List<Task>;
    private values: List<Taken | null>;

    constructor() {
        this.segments = new Arena<Segment>();
        this.pending = createList<Task>();
        this.values = createList<Taken | null>();
    }

    private push(this: mut<Expressions>, task: Task): void {
        appendRow(this.pending, task);
    }
    private put(this: mut<Expressions>, value: Taken | null): void {
        appendRow(this.values, value);
    }

    private constant(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        row: TypedExpression,
        visit: Visit,
    ): boolean {
        const op = row.meaning;
        if (is<Scalar | OpenNumber | string>(op)) {
            const value = constant(frame, row.type, op);
            const lent = visit.mode !== null && visit.mode.read() && is<Scalar>(op) && op.kind.same(kindAbsence);
            this.put(lent ? stored(frame, row.node, row.type, value, readPassing) : value);
            return true;
        }
        if (is<ModuleRead | Required>(op)) {
            const key = is<ModuleRead>(op)
                ? new Id<ModuleConstantKey>(op.position)
                : frame.targets.required(row.node, op.made);
            if (is<EvaluationTarget>(key)) {
                const result = required(frame, row, key);
                this.put(deliver(frame, row.node, result, visit.mode));
                return true;
            }
            if (!is<Id<ModuleConstantKey>>(key)) {
                const value = is<Id<Constant>>(key) ? key : frame.constants.add(key);
                const mode = visit.mode ?? readPassing;
                const slot = is<Id<Constant>>(key) || (is<AbsentConstant>(key) && mode.read());
                this.put(slot ? stored(frame, row.node, row.type, value, mode) : value);
                return true;
            }
            const place = frame.builder.rows.places.add(new Place(key, new Run<Step, BodyPool>(0, 0), row.type));
            this.put(read(frame, row.node, place, visit.mode ?? readPassing));
            return true;
        }
        if (frame.fragment && is<Read>(op)) {
            const value = rows.known.constant(rows.expressions, visit.id);
            if (value !== null) {
                const result = given(frame, row, value);
                this.put(deliver(frame, row.node, result, visit.mode));
                return true;
            }
            const source = rows.known.deferred(rows.expressions, visit.id);
            if (source !== null) {
                const same = rows.expressions.at(source).type.same(row.type);
                const mode = same ? visit.mode : (visit.mode ?? readPassing);
                if (mode !== null && !same) {
                    this.push(new ConvertInput(source, row.type, mode));
                }
                this.push(Visit.value(source, mode));
                return true;
            }
        }
        if (is<IdentityRead>(op)) {
            this.put(frame.constants.add(new TypeKeyConstant(row.type, op.subject)));
            return true;
        }
        if (is<StaticRead>(op)) {
            this.put(frame.constants.add(new StaticConstant(row.type, op.term)));
            return true;
        }
        return false;
    }

    private fields(this: mut<Expressions>, rows: TypedRows, literal: RecordValue): void {
        for (let i = literal.count; i > 0; i -= 1) {
            const part = rows.part(literal, i - 1);
            if (part.place !== null) {
                this.push(new ConvertInput(part.value, part.type, part.access));
            }
            this.push(Visit.value(part.value, part.access));
        }
    }

    private elements(this: mut<Expressions>, rows: TypedRows, array: ArrayValue): void {
        for (let i = array.count; i > 0; i -= 1) {
            const id = rows.argument(array.first, i - 1);
            this.push(new ConvertInput(id, array.element, ownedPassing));
            this.push(Visit.value(id, ownedPassing));
        }
    }

    // Each part after the first source goes into the list before the next one is evaluated.
    private list(this: mut<Expressions>, rows: TypedRows, id: ExpressionId, list: ListValue): void {
        const start = leading(rows, list);
        let following: uint32 = 0;
        for (let i = list.count; i > 0; i -= 1) {
            const part = rows.argument(list.first, i - 1);
            if (i > start) {
                this.push(new Fill(id, part, following));
            }
            if (i === start) {
                this.push(new Fill(id, null, start));
            }
            if (!is<ListSource>(rows.expressions.at(part).meaning)) {
                following += 1;
                this.push(new ConvertInput(part, list.element, ownedPassing));
            }
            this.push(Visit.value(part, ownedPassing));
        }
        if (start === 0) {
            this.push(new Fill(id, null, start));
        }
    }

    // The texts that are joined, the first one on top.
    private texts(this: mut<Expressions>, rows: TypedRows, id: ExpressionId): void {
        const parts = partsOf(rows, id);
        for (let i = parts.count(); i > 0; i -= 1) {
            this.push(Visit.value(parts.at(i - 1), ownedPassing));
        }
    }

    private visit(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        if (!frame.admit(row.node)) {
            return;
        }
        const op = row.meaning;
        if (this.constant(frame, rows, row, visit)) {
            return;
        }
        if (is<DefaultObject | QuotedRead>(op)) {
            const result = is<QuotedRead>(op) ? quotedInput(frame, row, op) : emptyObject(frame, row);
            this.put(deliver(frame, row.node, result, visit.mode));
            return;
        }
        if (is<Read | Building | Element | Projection | View | Present | Transfer>(op)) {
            const leaf = is<Transfer>(op) ? op.operand : visit.id;
            this.push(new Project(visit, new Segment(leaf, null), is<Transfer>(op) ? op : null));
            return;
        }
        if (is<Tested>(op)) {
            this.match(frame, rows, visit, op);
            return;
        }
        if (is<ArrowValue>(op)) {
            const closure = close(frame, rows, visit.id, op);
            this.put(deliver(frame, row.node, closure, visit.mode));
            return;
        }
        if (is<FunctionReference>(op)) {
            const target = frame.targets.target(op.target);
            this.put(frame.constants.add(new CallableConstant(row.type, target)));
            return;
        }
        if (is<ListSource>(op)) {
            const lent = frame.targets.kind(rows.expressions.at(op.list).type).same(kindSlice);
            this.push(Visit.value(op.list, lent ? readPassing : ownedPassing));
            return;
        }
        this.push(new Finish(visit));
        if (is<ValueCall>(op)) {
            this.schedule(frame, rows, op);
        } else if (is<DirectCall>(op)) {
            this.inputs(frame, rows, op, false);
        } else if (is<ArrayValue>(op)) {
            this.elements(rows, op);
        } else if (is<ListValue>(op)) {
            this.list(rows, visit.id, op);
        } else if (is<RecordValue>(op)) {
            this.fields(rows, op);
        } else if (is<RecordSource>(op)) {
            this.push(Visit.value(op.value, op.lent ? readPassing : ownedPassing));
        } else if (is<Joining>(op)) {
            this.texts(rows, visit.id);
        } else if (is<Choice>(op)) {
            this.choose(rows, op, visit.mode ?? ownedPassing);
        } else if (is<ShortCircuit>(op)) {
            this.push(Visit.value(op.left, ownedPassing));
        } else if (is<BoundCalculation>(op)) {
            this.pair(op.left, op.right, readPassing);
        } else if (is<Calculation>(op)) {
            this.pair(op.left, op.right, ownedPassing);
        } else if (is<OpenCalculation>(op)) {
            if (op.right === null) {
                this.push(Visit.value(op.left, ownedPassing));
            } else {
                this.pair(op.left, op.right, ownedPassing);
            }
        } else if (is<Comparison>(op)) {
            this.pair(op.left, op.right, compared(op));
        } else if (is<Conversion>(op)) {
            this.push(Visit.value(op.operand, ownedPassing));
        } else if (is<UnaryCalculation>(op)) {
            this.push(Visit.value(op.operand, ownedPassing));
        } else if (is<Negation>(op)) {
            this.push(Visit.value(op.operand, ownedPassing));
        } else if (is<ErrorValue>(op)) {
            this.push(Visit.value(op.source, ownedPassing));
        } else if (is<Awaiting>(op)) {
            this.push(Visit.value(op.task, ownedPassing));
        } else if (is<Shown>(op)) {
            this.push(Visit.value(op.source, visit.mode ?? ownedPassing));
        } else if (is<ResourceCall>(op)) {
            this.operands(frame, rows, op);
        } else {
            throw new Error("Fault in a checked body");
        }
    }

    // An input of a function. Its type can be a union that has the type of the argument as an arm.
    private input(this: mut<Expressions>, frame: Frame, rows: TypedRows, given: ConvertInput): void {
        const copied = rows.copies(given.input);
        if (copied) {
            this.push(new CopiedInput(given.input, given.to));
        } else if (converts(frame, rows.expressions.at(given.input).type, given.to)) {
            this.push(given);
        }
        this.push(Visit.value(given.input, copied ? ownedPassing : given.mode));
    }

    // `held` says that the first input is there already.
    private inputs(this: mut<Expressions>, frame: Frame, rows: TypedRows, call: DirectCall, held: boolean): void {
        for (let i: uint32 = call.count; i > 0; i -= 1) {
            const mode = frame.targets.access(call.target, i - 1);
            const id = rows.argument(call.first, i - 1);
            const to = frame.targets.parameter(call.target, i - 1);
            const plain = frame.targets.job(call.target, i - 1);
            if (plain !== null && to !== null) {
                this.push(new JobInput(id, to, plain));
            }
            if (held && i === 1) {
                if (to !== null && converts(frame, rows.expressions.at(id).type, to)) {
                    this.push(new ConvertInput(id, to, mode));
                }
            } else if (to === null) {
                this.push(Visit.value(id, mode));
            } else {
                this.input(frame, rows, new ConvertInput(id, to, mode));
            }
        }
    }

    private operands(this: mut<Expressions>, frame: Frame, rows: TypedRows, call: ResourceCall): void {
        const to = call.input === null ? null : call.input.type;
        for (let i: uint32 = call.count; i > 0; i -= 1) {
            const id = rows.argument(call.first, i - 1);
            const mode = call.operation.inputs.at(i - 1);
            if (to !== null && i === call.count && converts(frame, rows.expressions.at(id).type, to)) {
                this.push(new ConvertInput(id, to, mode));
            }
            this.push(Visit.value(id, mode));
        }
    }

    // The function comes first and is held until the call.
    private schedule(this: mut<Expressions>, frame: Frame, rows: TypedRows, call: ValueCall): void {
        const type = rows.expressions.at(call.callee).type;
        for (let i: uint32 = call.count; i > 0; i -= 1) {
            const input = frame.targets.input(type, i - 1);
            const id = rows.argument(call.first, i - 1);
            this.input(frame, rows, new ConvertInput(id, input.type, input.access));
        }
        this.push(
            frame.targets.callableOnce(type)
                ? Visit.value(call.callee, ownedPassing)
                : Visit.callee(rows, call.callee, call.exclusive),
        );
    }

    private choose(this: mut<Expressions>, rows: TypedRows, choice: Choice, mode: PassingMode): void {
        const check = rows.expressions.at(choice.test).meaning;
        const test = Visit.value(choice.test, ownedPassing);
        if (is<Tested>(check) && check.question.retain) {
            this.push(new Finish(test));
            const access = retained(rows, check.subject, choice.yes, mode);
            this.push(Visit.value(check.subject, access));
        } else {
            this.push(test);
        }
    }

    private match(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit, check: Tested): void {
        const leaf = check.subject;
        const root = rootOf(frame, rows, leaf);
        const slot = answered(frame, rows, root) ? null : named(frame, rows, root);
        if (slot !== null && check.known === null && !indexed(frame, rows, leaf)) {
            const place = projected(frame, rows, leaf, slot, false);
            const row = rows.expressions.at(visit.id);
            const value = test(frame, rows.expressions.at(leaf), check, place);
            this.put(deliver(frame, row.node, value, visit.mode));
            return;
        }
        this.push(new Finish(visit));
        this.push(Visit.value(leaf, readPassing));
    }

    // `itself` asks for the place and not only for what it holds.
    private prepare(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, path: Segment, itself: boolean): void {
        scheduleIndices(frame, rows, this.segments, path, this.pending);
        const root = rootOf(frame, rows, path.leaf);
        const slot = !itself && answered(frame, rows, root) ? null : named(frame, rows, root);
        if (slot !== null) {
            this.put(slot);
        } else if (!is<Present>(rows.expressions.at(root).meaning)) {
            this.push(Visit.value(root, null));
        }
    }

    private project(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Project): void {
        const root = rootOf(frame, rows, task.path.leaf);
        const base = rows.expressions.at(root).meaning;
        const transfer = task.transfer;
        if (is<Choice>(base) && transfer !== null && !transfer.moving && root.same(transfer.operand)) {
            // Clone the loan of the joined type. Its arms may have different representations.
            this.push(new Computed(task));
            this.push(Visit.value(root, readPassing));
        } else if (is<Choice>(base)) {
            // The choice itself adds no step to the place of either arm.
            const suffix = root.same(task.path.leaf) ? task.path.next : this.segments.add(task.path);
            this.push(new Selection(task, suffix, base));
            this.choose(rows, base, readPassing);
        } else {
            this.push(new Computed(task));
            this.prepare(frame, rows, task.path, transfer !== null && transfer.moving);
        }
    }

    private select(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        visit: Visit,
        choice: Choice | ShortCircuit,
        selection: Selection | null,
    ): void {
        const id = is<Choice>(choice) ? choice.test : choice.left;
        const test = predicate(frame, rows, id, popRow(this.values));
        if (test === null) {
            this.put(null);
            return;
        }
        const row = rows.expressions.at(
            selection !== null && selection.suffix === null ? selection.project.path.leaf : visit.id,
        );
        const mode = is<Choice>(choice) && visit.mode !== null ? visit.mode : ownedPassing;
        if (is<Choice>(choice)) {
            const first = rows.expressions.at(choice.yes);
            // The left has run. An impossible present value is not a written arm and cannot reach a join.
            if (is<Present>(first.meaning) && frame.targets.kind(first.type).same(kindNever)) {
                popRow(this.values);
                if (selection === null || selection.suffix === null) {
                    this.push(new ConvertInput(choice.no, row.type, mode));
                }
                this.child(visit, selection, choice.no, mode);
                return;
            }
        }
        const branch = visit.statement && is<Choice>(choice) && !is<Present>(rows.expressions.at(choice.yes).meaning);
        const fork =
            branch && is<Choice>(choice)
                ? new Fork(test, null, choice.yes, choice.no, mode)
                : Fork.begin(frame, row, choice, test, mode);
        const yes = selection === null ? presentArm(frame, rows, row, fork, this.values) : null;
        this.arm(frame, rows, row, new Arm(visit, fork, yes, selection));
    }

    private pair(this: mut<Expressions>, left: ExpressionId, right: ExpressionId, mode: PassingMode): void {
        this.push(Visit.value(right, mode));
        this.push(Visit.value(left, mode));
    }

    private arm(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, row: TypedExpression, task: Arm): void {
        frame.arm();
        this.push(task);
        const first = task.yes === null;
        const child = first ? task.fork.yes : task.fork.no;
        if (child === null) {
            this.put(constant(frame, row.type, truth(first)));
        } else if (task.visit.statement && task.fork.slot === null && is<Choice>(row.meaning)) {
            this.push(statement(frame, rows, child));
        } else if (task.visit.invoked) {
            this.push(Visit.callee(rows, child, rows.changes(child)));
        } else {
            this.child(task.visit, task.selection, child, task.fork.mode);
        }
    }

    private child(
        this: mut<Expressions>,
        visit: Visit,
        selection: Selection | null,
        id: ExpressionId,
        mode: PassingMode,
    ): void {
        if (selection === null) {
            this.push(Visit.value(id, mode));
        } else {
            this.push(new Project(visit, new Segment(id, selection.suffix), selection.project.transfer));
        }
    }

    private finish(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        const op = row.meaning;
        let value: Taken | null = null;
        if (is<DirectCall>(op)) {
            value = invoke(frame, row, op, this.values);
        } else if (is<BoundCalculation>(op)) {
            const run = argumentsOf(frame, 2, this.values);
            if (run !== null) {
                value = resultOfExpression(frame, row.type, ownedPassing);
                frame.emit(new Origin(row.node, roleWritten), new Call(value, op.bound, run));
            }
        } else if (is<ValueCall>(op)) {
            value = invokeValue(frame, row, rows.expressions.at(op.callee).type, op, this.values);
        } else if (is<ArrayValue>(op)) {
            value = buildArray(frame, row, op.count, op.fill, this.values);
        } else if (is<RecordSource>(op)) {
            takeFields(frame, rows, row, op, this.values);
            return;
        } else if (is<ListValue>(op)) {
            value = popRow(this.values);
        } else if (is<RecordValue>(op)) {
            value = buildRecord(frame, rows, row, op, this.values);
        } else if (is<Joining>(op)) {
            value = join(frame, rows, visit.id, this.values);
        } else if (is<Awaiting>(op)) {
            value = wait(frame, row, popRow(this.values));
        } else if (is<ResourceCall>(op)) {
            value = operate(frame, row, op, this.values);
        } else if (is<ErrorValue>(op)) {
            value = createError(frame, row, popRow(this.values), op.native);
        } else if (is<Shown>(op)) {
            value = show(frame, row, rows.expressions.at(op.source).type, popRow(this.values));
        } else if (is<Tested>(op)) {
            const source = popRow(this.values);
            // The first arm of a coalescing choice takes this value immediately after the predicate.
            if (op.question.retain && source !== null) {
                this.put(source);
            }
            value = tested(frame, rows.expressions.at(op.subject), op, source);
        } else if (is<Choice | ShortCircuit>(op)) {
            this.select(frame, rows, visit, op, null);
            return;
        } else if (is<Comparison | Calculation>(op) || (is<OpenCalculation>(op) && op.right !== null)) {
            const right = popRow(this.values);
            value = binary(frame, row, popRow(this.values), right);
        } else {
            value = unary(frame, row, popRow(this.values));
        }
        if (visit.statement && is<DirectCall | ValueCall | ResourceCall>(op) && is<Id<Slot>>(value)) {
            background(frame, row, value);
        }
        this.put(deliver(frame, row.node, value, visit.mode));
    }

    private joined(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Arm): void {
        const selection = task.selection;
        const row = rows.expressions.at(
            selection !== null && selection.suffix === null ? selection.project.path.leaf : task.visit.id,
        );
        const yes = task.yes;
        const child = yes === null ? task.fork.yes : task.fork.no;
        let value = popRow(this.values);
        if (child !== null && task.fork.slot !== null && (selection === null || selection.suffix === null)) {
            const source = rows.expressions.at(child);
            // The union of an absence is a value of its own, also if the choice gives loans.
            const wide = widen(frame, source, source.type, row.type, value);
            value = deliver(frame, source.node, wide, task.fork.mode);
        }
        const block = task.fork.arm(frame, row, value);
        if (yes === null) {
            this.arm(frame, rows, row, new Arm(task.visit, task.fork, block, task.selection));
            return;
        }
        const result = task.fork.finish(frame, row, yes, block);
        this.put(deliver(frame, row.node, result, task.visit.mode));
    }

    run(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        id: ExpressionId,
        mode: PassingMode | null,
    ): Taken | null {
        this.push(Visit.value(id, mode));
        return this.drain(frame, rows);
    }

    discard(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
        this.push(statement(frame, rows, id));
        this.drain(frame, rows);
    }

    destination(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
        this.prepare(frame, rows, new Segment(id, null), true);
        return this.drain(frame, rows);
    }

    supplied(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId, first: Taken): Taken | null {
        const call = rows.expressions.at(id).meaning;
        this.put(first);
        this.push(new Finish(Visit.value(id, ownedPassing)));
        if (is<BoundCalculation>(call)) {
            this.push(Visit.value(call.right, readPassing));
        } else if (is<DirectCall>(call)) {
            this.inputs(frame, rows, call, true);
        } else {
            throw new Error("Expected a call with its first input");
        }
        return this.drain(frame, rows);
    }

    private drain(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows): Taken | null {
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Visit>(task)) {
                this.visit(frame, rows, task);
            } else if (is<Fill>(task)) {
                const made = task.apply(frame, rows, this.values);
                this.put(made);
            } else if (is<IndexInput>(task)) {
                const snapshot = task.begin(frame, rows, this.segments, this.values);
                this.push(snapshot);
                this.push(Visit.value(task.element.index, ownedPassing));
            } else if (is<Snapshot>(task)) {
                const index = popRow(this.values);
                if (index === null) {
                    popRow(this.values);
                    this.put(null);
                } else {
                    task.save(frame, rows, index);
                }
            } else if (is<ConvertInput>(task)) {
                const source = rows.expressions.at(task.input);
                const input = popRow(this.values);
                const value = widen(frame, source, source.type, task.to, input);
                this.put(deliver(frame, source.node, value, task.mode));
            } else if (is<CopiedInput>(task)) {
                const input = popRow(this.values);
                this.put(task.finish(frame, rows, input));
            } else if (is<JobInput>(task)) {
                const input = popRow(this.values);
                this.put(task.finish(frame, rows, input));
            } else if (is<Finish>(task)) {
                this.finish(frame, rows, task.visit);
            } else if (is<Project>(task)) {
                this.project(frame, rows, task);
            } else if (is<Selection>(task)) {
                this.select(frame, rows, task.project.visit, task.choice, task);
            } else if (is<Computed>(task)) {
                const root = popRow(this.values);
                const value = task.project.finish(frame, rows, root, this.segments);
                this.put(value);
            } else {
                this.joined(frame, rows, task);
            }
            if (frame.stopped()) {
                return null;
            }
        }
        if (rowCount(this.values) !== 1) {
            throw new Error("Unexpected number of expression results");
        }
        return popRow(this.values);
    }
}

export function destinationRoot(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    let work = new Expressions();
    return work.destination(frame, rows, id);
}

// The read still observes initialization and loan conflicts. It creates no second owner.
function statement(frame: Frame, rows: TypedRows, id: ExpressionId): Visit {
    const row = rows.expressions.at(id);
    const kind = frame.targets.kind(row.type);
    const place = is<Read | Building | Element | Projection | View | Choice>(row.meaning);
    const read = place && !kind.same(kindVoid);
    return new Visit(id, read ? readPassing : null, true, false);
}

function background(frame: mut<Frame>, row: TypedExpression, value: Id<Slot>): void {
    const slot = frame.builder.rows.slots.at(value);
    if (!slot.content.owned()) {
        return;
    }
    const kind = frame.targets.kind(slot.type);
    // Substitution removes the transfer if an open result turns out to be an ordinary value.
    if (kind.same(kindTask) || kind.same(kindVariable) || kind.same(kindApplication)) {
        frame.emit(new Origin(row.node, roleWritten), new Background(value));
    }
}

export function discard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
    let work = new Expressions();
    work.discard(frame, rows, id);
}

// A call whose first input has been evaluated.
export function supplied(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, first: Taken): Taken | null {
    let work = new Expressions();
    return work.supplied(frame, rows, id, first);
}

export function expression(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    return granted(frame, rows, id, ownedPassing);
}

export function granted(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
    let work = new Expressions();
    return work.run(frame, rows, id, mode);
}
