import { Complete as Completed } from "../../core/operations/build.js";
import { invocation, type Invoked, unary as invokeUnary } from "../frame/invocation.js";
import { Write } from "../../core/operations/transfer.js";
import {
    Handoff as HandoffPhase,
    type Point,
    Acquire,
    ProofOnly,
    Complete,
    Convert,
    Observe,
} from "../../core/bodies/structure.js";
import { Child, OpenQuotation, OpenScalar, type Pause } from "../../core/bodies/links.js";
import {
    Cast,
    Coalesce,
    Prefix,
    Compare,
    Conditional,
    Construct,
    type ConstructionPart,
    type ExpressionKind,
    FunctionValue,
    Interpolate,
    Literal,
    Negate,
    Read as BindingRead,
    Scalar as Numeric,
    ShortCircuit as Logical,
    Start,
    TypeTest,
    Wait,
} from "../../core/bodies/expressions.js";
import { pause } from "../frame/occurrences.js";
import type { Target } from "../../core/operations/call.js";
import { Arena } from "../../base/identity/arena.js";
import { Background } from "../../core/operations/control.js";
import { Origin, roleTransfer, roleWritten } from "../../core/storage/origin.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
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
import { Error, is, move, type owned, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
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
import { ownedPassing, readPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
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
import { buildArray, Fill, leading, Snapshot, spreadInput } from "./arrays.js";
import { close } from "./closures.js";
import { presentArm, retained } from "./coalesce.js";
import { emptyObject, quotedInput } from "../frame/construction.js";
import { indexed, named, pathKind, projected, rootOf, Segment } from "../places/places.js";
import { buildRecord, type Spread, takeFields } from "./records.js";
import { deliver, read } from "../places/transfers.js";
import { argumentsOf, invoke, invokeValue, required } from "../calls/calls.js";
import { createError } from "../frame/errors.js";
import { Tested as TestedOperand, Fork, predicate } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";
import { join, partsOf } from "../calls/joining.js";
import { show } from "../calls/interfaces.js";
import { binary, unary } from "../values/operators.js";
import { operate } from "./resources.js";
import { wait } from "./suspension.js";
import { converts, test, tested, widen, widenArm } from "../places/unions.js";
import { constant, resultOfExpression, stored } from "../values/values.js";
import {
    Arm,
    CloneInput,
    Computed,
    ConvertInput,
    CopiedInput,
    Fallback,
    Finish,
    IndexInput,
    JobInput,
    PathPart,
    Project,
    scheduleIndices,
    Selection,
    type Task,
    Visit,
} from "./tasks.js";

function open(frame: mut<Frame>, row: TypedExpression): void {
    frame.occurrences.expression(frame.builder, new Origin(row.node, roleWritten), row.type);
}

type Kind = ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation;

function end(frame: mut<Frame>, visit: Visit, kind: owned<Kind>): void {
    finishKind(frame, visit, move(kind), true);
}

function finishKind(frame: mut<Frame>, visit: Visit, kind: owned<Kind>, returns: boolean): void {
    const decision = visit.tested && returns ? frame.builder.decision() : null;
    frame.occurrences.endExpression(frame.builder, move(kind), visit.mode ?? ownedPassing, decision);
}

function directRead(frame: mut<Frame>, row: TypedExpression, slot: SlotId, mode: PassingMode): void {
    open(frame, row);
    const kind = new BindingRead(frame.builder.binding(slot), frame.builder.acquisition(null));
    frame.occurrences.endExpression(frame.builder, kind, mode, null);
}

function absent(frame: Frame, rows: TypedRows, choice: Choice): boolean {
    const yes = rows.expressions.at(choice.yes);
    return is<Present>(yes.meaning) && frame.targets.kind(yes.type).same(kindNever);
}

// A bare coalescence can return the payload or keep the original union.
// Every other conversion needs a child on the selected arm.
function implicit(rows: TypedRows, id: ExpressionId, result: TypeId): boolean {
    const row = rows.expressions.at(id);
    const present = row.meaning;
    return is<Present>(present) && (row.type.same(result) || rows.expressions.at(present.source).type.same(result));
}

function testKind(frame: mut<Frame>, check: Tested, acquire: Point | null): TypeTest<Child> {
    let types = createList<TypeId>();
    const type = frame.targets.open(check.question.pattern) ? check.question.pattern : check.split.matched;
    if (frame.targets.kind(type).same(kindUnion)) {
        for (let i: uint32 = 0; i < frame.targets.alternativeCount(type); i += 1) {
            appendRow(types, frame.targets.alternative(type, i));
        }
    } else {
        appendRow(types, type);
    }
    const input = frame.occurrences.child(acquire ?? frame.builder.point(new Observe()));
    return new TypeTest<Child>(input, move(types));
}

// Objects are only looked at.
function compared(op: Comparison): PassingMode {
    const subject = op.subject;
    return is<PlainSubject>(subject) && subject.same(compareIdentity) ? readPassing : ownedPassing;
}

// The value of a constant local. The type of the local can be a union that has the type of the value as an arm.
function given(frame: mut<Frame>, row: TypedExpression, value: Scalar | string, visit: Visit): Taken | null {
    const wide = frame.targets.kind(row.type).same(kindUnion);
    const type = wide ? frame.targets.primitive(is<string>(value) ? kindString : value.kind) : row.type;
    const id = constant(frame, type, value);
    const result = widen(frame, row, type, row.type, id);
    end(frame, visit, new Literal(id));
    return result;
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
    private spreads: List<Spread>;
    private lists: List<List<ConstructionPart<Child>>>;

    constructor() {
        this.segments = new Arena<Segment>();
        this.pending = createList<Task>();
        this.values = createList<Taken | null>();
        this.spreads = createList<Spread>();
        this.lists = createList<List<ConstructionPart<Child>>>();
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
            end(frame, visit, new Literal(value));
            return true;
        }
        if (is<ModuleRead | Required>(op)) {
            const key = is<ModuleRead>(op)
                ? new Id<ModuleConstantKey>(op.position)
                : frame.targets.required(row.node, op.made);
            if (is<EvaluationTarget>(key)) {
                const result = required(frame, row, key);
                this.put(deliver(frame, row.node, result.result, visit.mode, new Observe()));
                const kind = result.expression(frame, 0, false);
                end(frame, visit, move(kind));
                return true;
            }
            if (!is<Id<ModuleConstantKey>>(key)) {
                const value = is<Id<Constant>>(key) ? key : frame.constants.add(key);
                const mode = visit.mode ?? readPassing;
                const slot = is<Id<Constant>>(key) || (is<AbsentConstant>(key) && mode.read());
                this.put(slot ? stored(frame, row.node, row.type, value, mode) : value);
                end(frame, visit, new Literal(value));
                return true;
            }
            const place = frame.builder.rows.places.add(new Place(key, new Run<Step, BodyPool>(0, 0), row.type));
            this.put(read(frame, row.node, place, visit.mode ?? readPassing, new Acquire()));
            const acquire = frame.builder.acquisition(null);
            end(frame, visit, new BindingRead(key, acquire));
            return true;
        }
        if (frame.fragment && is<Read>(op)) {
            const value = rows.known.constant(rows.expressions, visit.id);
            if (value !== null) {
                const result = given(frame, row, value, visit);
                this.put(deliver(frame, row.node, result, visit.mode, new Observe()));
                return true;
            }
            const source = rows.known.deferred(rows.expressions, visit.id);
            if (source !== null) {
                this.push(new Finish(visit));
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
            const value = frame.constants.add(new TypeKeyConstant(row.type, op.subject));
            this.put(value);
            end(frame, visit, new Literal(value));
            return true;
        }
        if (is<StaticRead>(op)) {
            const value = frame.constants.add(new StaticConstant(row.type, op.term));
            this.put(value);
            end(frame, visit, new Literal(value));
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
        appendRow(this.lists, createList<ConstructionPart<Child>>());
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
        if (is<ListSource>(op)) {
            const lent = frame.targets.kind(rows.expressions.at(op.list).type).same(kindSlice);
            const input = spreadInput(frame, rows, row, op);
            this.push(Visit.value(input, lent ? readPassing : ownedPassing));
            return;
        }
        if (is<RecordSource>(op)) {
            this.push(new Finish(visit));
            this.push(Visit.value(op.value, op.lent ? readPassing : ownedPassing));
            return;
        }
        open(frame, row);
        if (this.constant(frame, rows, row, visit)) {
            return;
        }
        if (is<QuotedRead>(op)) {
            const quote = quotedInput(frame, row, op);
            this.put(deliver(frame, row.node, quote.result, visit.mode, new Observe()));
            end(frame, visit, new OpenQuotation(quote.quotation));
            return;
        }
        if (is<DefaultObject>(op)) {
            const result = emptyObject(frame, row);
            const binding = frame.builder.binding(result);
            const complete = frame.builder.point(new Complete());
            frame.emitAt(new Origin(row.node, roleWritten), new Completed(result), complete);
            this.put(deliver(frame, row.node, result, visit.mode, new Observe()));
            end(frame, visit, new Construct<Child>(binding, createList<ConstructionPart<Child>>(), complete));
            return;
        }
        if (is<Transfer>(op) && !op.moving) {
            const target = frame.targets.copy(row.type);
            if (target !== null) {
                this.push(new CloneInput(visit, target));
                this.push(Visit.value(op.operand, readPassing));
                return;
            }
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
            this.put(deliver(frame, row.node, closure.result, visit.mode, new Observe()));
            const captures = frame.occurrences.children(op.count, closure.handoff);
            const body = frame.closure(op.arrow);
            end(frame, visit, new FunctionValue<Child>(body, move(captures)));
            return;
        }
        if (is<FunctionReference>(op)) {
            const target = frame.targets.target(op.target);
            const value = frame.constants.add(new CallableConstant(row.type, target));
            this.put(value);
            end(frame, visit, new Literal(value));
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
        } else if (is<Joining>(op)) {
            this.texts(rows, visit.id);
        } else if (is<Choice>(op)) {
            this.choose(frame, rows, op, visit.mode ?? ownedPassing, row.type);
        } else if (is<ShortCircuit>(op)) {
            this.push(Visit.test(op.left));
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

    private choose(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        choice: Choice,
        mode: PassingMode,
        result: TypeId | null,
    ): void {
        const check = rows.expressions.at(choice.test).meaning;
        const test = Visit.test(choice.test);
        if (is<Tested>(check) && check.question.retain) {
            const access = retained(rows, check.subject, choice.yes, mode);
            if (absent(frame, rows, choice)) {
                this.push(Visit.value(check.subject, access));
                return;
            }
            const explicit = result === null || !implicit(rows, choice.yes, result);
            if (explicit) {
                open(frame, rows.expressions.at(choice.test));
            }
            this.push(new Finish(explicit ? test : Visit.value(choice.test, ownedPassing)));
            this.push(new Visit(check.subject, access, false, false, !explicit));
        } else {
            this.push(test);
        }
    }

    private match(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit, check: Tested): void {
        const leaf = check.subject;
        const root = rootOf(frame, rows, leaf);
        const slot = answered(frame, rows, root) ? null : named(frame, rows, root);
        if (slot !== null && check.known === null && !indexed(frame, rows, leaf)) {
            // Evaluate the named path under the test without introducing a second loan.
            let parts = createList<ExpressionId>();
            let current = leaf;
            while (!current.same(root)) {
                const step = rows.expressions.at(current);
                const member = step.meaning;
                open(frame, step);
                appendRow(parts, current);
                if (is<Projection>(member)) {
                    current = member.base;
                } else if (is<View>(member)) {
                    current = member.base;
                } else {
                    throw new Error("Expected a named test path");
                }
            }
            directRead(frame, rows.expressions.at(root), slot, readPassing);
            while (rowCount(parts) !== 0) {
                const id = popRow(parts);
                const kind = pathKind(frame, rows, id);
                frame.occurrences.endExpression(frame.builder, move(kind), readPassing, null);
            }
            const place = projected(frame, rows, leaf, slot, false);
            const row = rows.expressions.at(visit.id);
            const observation = frame.builder.point(new Observe());
            const value = test(frame, rows.expressions.at(leaf), check, place, observation);
            this.put(deliver(frame, row.node, value, visit.mode, new Observe()));
            const kind = testKind(frame, check, null);
            end(frame, visit, move(kind));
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
            if (!root.same(path.leaf) || path.next !== null) {
                directRead(frame, rows.expressions.at(root), slot, readPassing);
            }
            this.put(slot);
            return;
        }
        const current = rows.expressions.at(root);
        const branch = current.meaning;
        if (!is<Present>(branch)) {
            this.push(Visit.value(root, null));
        } else {
            const held = rowAt(this.values, rowCount(this.values) - 1);
            if (!is<Id<Slot>>(held)) {
                throw new Error("Missing saved projection base");
            }
            const nested = branch.payload && (path.next !== null || !path.leaf.same(root));
            if (nested) {
                open(frame, current);
            }
            directRead(frame, rows.expressions.at(branch.source), held, readPassing);
            if (nested) {
                const kind = pathKind(frame, rows, root);
                frame.occurrences.endExpression(frame.builder, move(kind), readPassing, null);
            }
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
            this.choose(frame, rows, base, readPassing, suffix === null ? rows.expressions.at(root).type : null);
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
        const row = rows.expressions.at(
            selection !== null && selection.suffix === null ? selection.project.path.leaf : visit.id,
        );
        const mode = is<Choice>(choice) && visit.mode !== null ? visit.mode : ownedPassing;
        const left = popRow(this.values);
        if (left !== null && is<Choice>(choice) && absent(frame, rows, choice)) {
            const widenTo = selection === null || selection.suffix === null ? row.type : null;
            this.push(new Fallback(visit, choice.no, widenTo));
            if (visit.invoked) {
                this.push(Visit.callee(rows, choice.no, rows.changes(choice.no)));
            } else {
                this.child(frame, rows, selection, choice.no, mode);
            }
            return;
        }
        const id = is<Choice>(choice) ? choice.test : choice.left;
        const test = predicate(frame, rows, id, left);
        if (test === null) {
            frame.occurrences.stopExpression(frame.builder, visit.mode ?? ownedPassing);
            this.put(null);
            return;
        }
        const decision = frame.occurrences.decision();
        const branch = visit.statement && is<Choice>(choice) && !is<Present>(rows.expressions.at(choice.yes).meaning);
        const fork =
            branch && is<Choice>(choice)
                ? new Fork(new TestedOperand(test, decision), null, choice.yes, choice.no, mode)
                : Fork.begin(frame, row, choice, new TestedOperand(test, decision), mode);
        const yes = selection === null ? presentArm(frame, rows, row, fork, this.values) : null;
        this.arm(frame, rows, row, new Arm(visit, fork, yes, selection, null));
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
        const selection = task.selection;
        const mode = task.fork.mode;
        if (child === null) {
            this.put(constant(frame, row.type, truth(first)));
        } else if (implicit(rows, child, row.type) && (selection === null || selection.suffix === null)) {
            // Coalesce already owns this child. Deliver the payload to the
            // fork without evaluating the left expression or opening a node.
            if (selection === null && !frame.admit(rows.expressions.at(child).node)) {
                return;
            }
            const visit = task.visit.invoked
                ? Visit.callee(rows, child, rows.changes(child))
                : Visit.value(child, mode);
            const transfer = selection === null ? null : selection.project.transfer;
            const project = new Project(visit, new Segment(child, null), transfer);
            const held = popRow(this.values);
            const value = project.finish(frame, rows, held, this.segments);
            this.put(value);
        } else if (task.visit.statement && task.fork.slot === null && is<Choice>(row.meaning)) {
            this.push(statement(frame, rows, child));
        } else if (task.visit.invoked) {
            this.push(Visit.callee(rows, child, rows.changes(child)));
        } else {
            this.child(frame, rows, selection, child, mode);
        }
    }

    private child(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        selection: Selection | null,
        child: ExpressionId,
        mode: PassingMode,
    ): void {
        if (selection === null) {
            this.push(Visit.value(child, mode));
        } else {
            const project = selection.project;
            const transfer = project.transfer;
            const result = selection.suffix === null ? child : transfer === null ? project.visit.id : transfer.operand;
            open(frame, rows.expressions.at(result));
            this.push(new Project(Visit.value(result, mode), new Segment(child, selection.suffix), transfer));
        }
    }

    private called(
        this: mut<Expressions>,
        frame: mut<Frame>,
        row: TypedExpression,
        visit: Visit,
        answer: Invoked,
        count: uint32,
        receiver: boolean,
    ): void {
        const slot = answer.result;
        this.put(deliver(frame, row.node, slot, visit.mode, new Observe()));
        const kind = answer.expression(frame, count, receiver);
        finishKind(frame, visit, move(kind), slot !== null);
        if (visit.statement && slot !== null) {
            background(frame, row, slot);
        }
    }

    private presence(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        visit: Visit,
        check: Tested,
        source: Taken | null,
    ): void {
        if (source === null) {
            frame.occurrences.stopExpression(frame.builder, ownedPassing);
            this.put(null);
            return;
        }
        const row = rows.expressions.at(check.subject);
        const access = is<Id<Slot>>(source) ? frame.builder.rows.slots.at(source).content : ownedPassing;
        const saved = resultOfExpression(frame, row.type, access);
        if (saved === null) {
            throw new Error("Missing coalescing subject");
        }
        const acquire = frame.builder.point(new Acquire());
        const place = frame.builder.place(saved);
        frame.emitAt(new Origin(row.node, roleWritten), new Write(place, source, null), acquire);
        this.put(saved);
        this.put(tested(frame, row, check, saved));
        const kind = testKind(frame, check, acquire);
        end(frame, visit, move(kind));
    }

    private finish(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, visit: Visit): void {
        const row = rows.expressions.at(visit.id);
        const op = row.meaning;
        let value: Taken | null = null;
        if (is<DirectCall>(op)) {
            const call = invoke(frame, row, op, this.values);
            this.called(frame, row, visit, call, op.count, op.target.header.receiver !== null);
            return;
        } else if (is<BoundCalculation>(op)) {
            const run = argumentsOf(frame, 2, this.values);
            const slot = run === null ? null : resultOfExpression(frame, row.type, ownedPassing);
            const call = invocation(frame, new Origin(row.node, roleWritten), op.bound, slot, run);
            this.called(frame, row, visit, call, 2, false);
            return;
        } else if (is<ValueCall>(op)) {
            const call = invokeValue(frame, row, rows.expressions.at(op.callee).type, op, this.values);
            this.called(frame, row, visit, call, op.count, false);
            return;
        } else if (is<ArrayValue>(op)) {
            const kind = buildArray(frame, row, op, this.values);
            const made = popRow(this.values);
            this.put(deliver(frame, row.node, made, visit.mode, new Observe()));
            end(frame, visit, move(kind));
            return;
        } else if (is<RecordSource>(op)) {
            const acquire = takeFields(frame, rows, row, op, this.values);
            appendRow(this.spreads, acquire);
            return;
        } else if (is<ListValue>(op)) {
            const made = popRow(this.values);
            if (!is<Id<Slot>>(made)) {
                throw new Error("Missing completed list");
            }
            const binding = frame.builder.binding(made);
            const parts = popRow(this.lists);
            const complete = frame.builder.point(new Complete());
            this.put(deliver(frame, row.node, made, visit.mode, new Observe()));
            end(frame, visit, new Construct<Child>(binding, move(parts), complete));
            return;
        } else if (is<RecordValue>(op)) {
            const kind = buildRecord(frame, rows, visit.id, this.spreads, this.values);
            const made = popRow(this.values);
            this.put(deliver(frame, row.node, made, visit.mode, new Observe()));
            end(frame, visit, move(kind));
            return;
        } else if (is<Joining>(op)) {
            value = join(frame, rows, visit.id, this.values);
        } else if (is<Awaiting>(op)) {
            const input = frame.occurrences.child(frame.builder.point(new Acquire()));
            const waiting = pause(frame.builder);
            const result = wait(frame, row, popRow(this.values), waiting);
            this.put(deliver(frame, row.node, result, visit.mode, new Observe()));
            end(frame, visit, new Wait<Child, Pause>(input, waiting));
            return;
        } else if (is<ResourceCall>(op)) {
            const call = operate(frame, rows, visit.id, op, this.values);
            this.called(frame, row, visit, call, op.count, false);
            return;
        } else if (is<ErrorValue>(op)) {
            const call = createError(frame, row, popRow(this.values), op.native);
            this.called(frame, row, visit, call, 1, false);
            return;
        } else if (is<Shown>(op)) {
            value = show(frame, row, rows.expressions.at(op.source).type, popRow(this.values));
        } else if (is<Tested>(op)) {
            const source = popRow(this.values);
            if (op.question.retain && visit.tested) {
                this.presence(frame, rows, visit, op, source);
                return;
            }
            // The first arm of a coalescing choice takes this value immediately after the predicate.
            if (op.question.retain && source !== null) {
                this.put(source);
            }
            value = tested(frame, rows.expressions.at(op.subject), op, source);
            if (op.question.retain) {
                this.put(value);
                return;
            }
        } else if (is<Read>(op)) {
            value = popRow(this.values);
        } else if (is<Choice | ShortCircuit>(op)) {
            this.select(frame, rows, visit, op, null);
            return;
        } else if (is<Comparison | Calculation>(op) || (is<OpenCalculation>(op) && op.right !== null)) {
            const right = popRow(this.values);
            if (is<Comparison>(op) && frame.retained(op.left) !== null) {
                if (is<Id<Constant>>(right)) {
                    frame.label(right);
                } else {
                    const fixed = rows.known.constant(rows.expressions, op.right);
                    if (fixed !== null) {
                        const value = constant(frame, rows.expressions.at(op.right).type, fixed);
                        frame.label(value);
                    }
                }
            }
            value = binary(frame, row, popRow(this.values), right);
        } else {
            value = unary(frame, row, popRow(this.values));
        }
        this.put(deliver(frame, row.node, value, visit.mode, new Observe()));
        if (is<Tested>(op)) {
            const kind = testKind(frame, op, null);
            end(frame, visit, move(kind));
        } else if (is<Joining>(op)) {
            const count = partsOf(rows, visit.id).count();
            const parts = frame.occurrences.children(count, frame.builder.point(new HandoffPhase()));
            end(frame, visit, new Interpolate<Child>(move(parts)));
        } else {
            const take = frame.builder.point(is<Conversion | Shown | Read>(op) ? new Convert() : new Observe());
            const left = frame.occurrences.child(take);
            if (is<Comparison>(op)) {
                const right = frame.occurrences.child(take);
                end(frame, visit, new Compare<Child>(left, op.relation, op.subject, right));
            } else if (is<Calculation>(op)) {
                const right = frame.occurrences.child(take);
                end(frame, visit, new Numeric<Child>(left, op.operation, right));
            } else if (is<UnaryCalculation>(op)) {
                end(frame, visit, new Numeric<Child>(left, op.operation, null));
            } else if (is<OpenCalculation>(op)) {
                const right = op.right === null ? null : frame.occurrences.child(take);
                end(frame, visit, new OpenScalar(op.operation, left, right));
            } else if (is<Negation>(op)) {
                end(frame, visit, new Negate<Child>(left));
            } else if (is<Conversion>(op)) {
                end(frame, visit, new Cast<Child>(left, op.operation, null));
            } else if (is<Shown>(op)) {
                const delivery = frame.targets.delivery(rows.expressions.at(op.source).type, row.type);
                end(frame, visit, new Cast<Child>(left, null, delivery));
            } else {
                end(frame, visit, new Cast<Child>(left, null, null));
            }
        }
    }

    private fallback(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, task: Fallback): void {
        let value = popRow(this.values);
        const target = task.widenTo;
        if (target !== null) {
            const source = rows.expressions.at(task.child);
            const wide = widenArm(frame, source, target, value);
            value = deliver(frame, source.node, wide, task.visit.mode, new ProofOnly());
        }
        this.put(value);
        const take = frame.builder.point(new Complete());
        const effects = frame.occurrences.children(1, take);
        const result = frame.occurrences.child(take);
        finishKind(frame, task.visit, new Prefix<Child>(move(effects), result), value !== null);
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
            const wide = implicit(rows, child, row.type)
                ? widen(frame, source, source.type, row.type, value)
                : widenArm(frame, source, row.type, value);
            value = deliver(frame, source.node, wide, task.fork.mode, new ProofOnly());
        }
        const block = task.fork.arm(frame, row, value);
        if (yes === null) {
            const acquire = child !== null && implicit(rows, child, row.type) ? frame.builder.acquisition(null) : null;
            this.arm(frame, rows, row, new Arm(task.visit, task.fork, block, task.selection, acquire));
            return;
        }
        const result = task.fork.finish(frame, row, yes, block);
        this.put(deliver(frame, row.node, result, task.visit.mode, new Observe()));
        const choice = task.selection === null ? row.meaning : task.selection.choice;
        const tested = frame.occurrences.child(task.fork.decision);
        const take = frame.builder.point(new Complete());
        const first = frame.occurrences.child(take);
        if (is<ShortCircuit>(choice)) {
            finishKind(frame, task.visit, new Logical<Child>(tested, choice.decisive, first), result !== null);
        } else if (
            is<Choice>(choice) &&
            implicit(rows, choice.yes, row.type) &&
            (selection === null || selection.suffix === null)
        ) {
            finishKind(frame, task.visit, new Coalesce<Child>(tested, first, task.acquire), result !== null);
        } else {
            const second = frame.occurrences.child(take);
            finishKind(frame, task.visit, new Conditional<Child>(tested, first, second), result !== null);
        }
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

    condition(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
        this.push(Visit.test(id));
        return this.drain(frame, rows);
    }

    discard(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
        this.push(statement(frame, rows, id));
        this.drain(frame, rows);
    }

    destination(
        this: mut<Expressions>,
        frame: mut<Frame>,
        rows: TypedRows,
        id: ExpressionId,
        mode: PassingMode,
    ): Taken | null {
        open(frame, rows.expressions.at(id));
        this.prepare(frame, rows, new Segment(id, null), true);
        const result = this.drain(frame, rows);
        if (!frame.stopped()) {
            if (result === null) {
                frame.occurrences.stopExpression(frame.builder, mode);
            } else {
                const kind = pathKind(frame, rows, id);
                frame.occurrences.endExpression(frame.builder, move(kind), mode, null);
            }
        }
        return result;
    }

    supplied(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows, id: ExpressionId, first: Taken): Taken | null {
        const call = rows.expressions.at(id).meaning;
        open(frame, rows.expressions.at(id));
        if (is<Id<Slot>>(first)) {
            const slot = frame.builder.rows.slots.at(first);
            const mode = slot.content;
            const operand = is<DirectCall>(call)
                ? rows.argument(call.first, 0)
                : is<BoundCalculation>(call)
                  ? call.left
                  : id;
            directRead(frame, rows.expressions.at(operand), first, mode);
        }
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

    // Unvisited arguments and input conversions precede the one enclosing
    // finish on the stack. Never discard a branch join or an outer task.
    private interrupt(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows): void {
        const size = rowCount(this.values);
        if (size === 0 || rowAt(this.values, size - 1) !== null) {
            return;
        }
        let initial = false;
        for (let i = rowCount(this.pending); i > 0; i -= 1) {
            const next = rowAt(this.pending, i - 1);
            if (is<Fill>(next)) {
                initial = initial || next.initial();
                continue;
            }
            if (is<Visit | ConvertInput | CopiedInput | JobInput>(next)) {
                continue;
            }
            if (!is<Finish>(next)) {
                return;
            }
            const mode = next.visit.mode;
            const row = rows.expressions.at(next.visit.id);
            const op = row.meaning;
            if (
                !is<
                    | DirectCall
                    | ValueCall
                    | BoundCalculation
                    | ResourceCall
                    | ErrorValue
                    | Calculation
                    | Comparison
                    | OpenCalculation
                    | UnaryCalculation
                    | Negation
                    | Conversion
                    | Shown
                    | Joining
                    | ArrayValue
                    | ListValue
                    | Awaiting
                >(op)
            ) {
                return;
            }
            const count = frame.occurrences.remaining();
            while (rowCount(this.pending) >= i) {
                popRow(this.pending);
            }
            for (let j: uint32 = 0; j < count; j += 1) {
                popRow(this.values);
            }
            if (is<ListValue>(op)) {
                const parts = popRow(this.lists);
                if (!initial) {
                    const receiver = popRow(this.values);
                    if (!is<Id<Slot>>(receiver)) {
                        throw new Error("Missing installed list");
                    }
                    const binding = frame.builder.binding(receiver);
                    const complete = frame.builder.point(new Complete());
                    const made = new Construct<Child>(binding, move(parts), complete);
                    const origin = new Origin(row.node, roleWritten);
                    frame.occurrences.stopConstruction(
                        frame.builder,
                        origin,
                        row.type,
                        move(made),
                        mode ?? ownedPassing,
                    );
                    this.put(null);
                    continue;
                }
                initial = false;
            }
            frame.occurrences.stopExpression(frame.builder, mode ?? ownedPassing);
            this.put(null);
        }
    }

    private drain(this: mut<Expressions>, frame: mut<Frame>, rows: TypedRows): Taken | null {
        while (rowCount(this.pending) !== 0) {
            const task = popRow(this.pending);
            if (is<Visit>(task)) {
                this.visit(frame, rows, task);
            } else if (is<Fill>(task)) {
                const last = rowCount(this.lists) - 1;
                const made = task.apply(frame, rows, this.values, editRow(this.lists, last));
                this.put(made);
            } else if (is<PathPart>(task)) {
                const kind = pathKind(frame, rows, task.id);
                frame.occurrences.endExpression(frame.builder, move(kind), readPassing, null);
            } else if (is<IndexInput>(task)) {
                if (rowAt(this.values, rowCount(this.values) - 1) !== null) {
                    const snapshot = task.begin(frame, rows, this.segments, this.values);
                    this.push(snapshot);
                    this.push(Visit.value(task.element.index, ownedPassing));
                }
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
                this.put(deliver(frame, source.node, value, task.mode, new ProofOnly()));
            } else if (is<CopiedInput>(task)) {
                const input = popRow(this.values);
                this.put(task.finish(frame, rows, input));
            } else if (is<CloneInput>(task)) {
                const row = rows.expressions.at(task.visit.id);
                const value = popRow(this.values);
                const input = is<Id<Constant>>(value) ? stored(frame, row.node, row.type, value, readPassing) : value;
                const result = input === null ? null : frame.temporary(row.type);
                const call = invokeUnary(frame, new Origin(row.node, roleTransfer), task.target, result, input);
                this.called(frame, row, task.visit, call, 1, false);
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
                const project = task.project;
                const value = project.finish(frame, rows, root, this.segments);
                this.put(value);
                const leaf = project.path.leaf;
                if (root === null) {
                    frame.occurrences.stopExpression(frame.builder, project.visit.mode ?? ownedPassing);
                } else {
                    const outer = project.path.next === null ? leaf : project.visit.id;
                    const kind = pathKind(frame, rows, outer);
                    finishKind(frame, project.visit, move(kind), value !== null);
                }
            } else if (is<Fallback>(task)) {
                this.fallback(frame, rows, task);
            } else {
                this.joined(frame, rows, task);
            }
            if (frame.stopped()) {
                return null;
            }
            this.interrupt(frame, rows);
        }
        if (rowCount(this.values) !== 1) {
            throw new Error("Unexpected number of expression results");
        }
        return popRow(this.values);
    }
}

export function destinationRoot(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode): Taken | null {
    let work = new Expressions();
    return work.destination(frame, rows, id, mode);
}

// The read still observes initialization and loan conflicts. It creates no second owner.
function statement(frame: Frame, rows: TypedRows, id: ExpressionId): Visit {
    const row = rows.expressions.at(id);
    const kind = frame.targets.kind(row.type);
    const place = is<Read | Building | Element | Projection | View | Choice>(row.meaning);
    const read = place && !kind.same(kindVoid);
    return new Visit(id, read ? readPassing : null, true, false, false);
}

function background(frame: mut<Frame>, row: TypedExpression, value: Id<Slot>): void {
    const slot = frame.builder.rows.slots.at(value);
    if (!slot.content.owned()) {
        return;
    }
    const kind = frame.targets.kind(slot.type);
    // Substitution removes the transfer if an open result turns out to be an ordinary value.
    if (kind.same(kindTask) || kind.same(kindVariable) || kind.same(kindApplication)) {
        const origin = new Origin(row.node, roleWritten);
        const type = frame.targets.primitive(kindVoid);
        frame.occurrences.wrap(frame.builder, origin, type);
        const at = frame.builder.point(new HandoffPhase());
        frame.emitAt(origin, new Background(value), at);
        const task = frame.occurrences.child(at);
        frame.occurrences.endExpression(frame.builder, new Start<Child>(task, true), ownedPassing, null);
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

export function condition(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    let work = new Expressions();
    return work.condition(frame, rows, id);
}

export function granted(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
    let work = new Expressions();
    return work.run(frame, rows, id, mode);
}
