import { Complete as Completed } from "../../core/operations/build.js";
import { type Invoked, unary as invokeUnary } from "../frame/invocation.js";
import { Write } from "../../core/operations/transfer.js";
import { Handoff as HandoffPhase, type Point, Acquire, Complete, Observe } from "../../core/bodies/structure.js";
import { Child, OpenQuotation, OpenScalar, type Pause } from "../../core/bodies/links.js";
import {
    Cast,
    Compare,
    Construct,
    type ConstructionPart,
    type ExpressionKind,
    FunctionValue,
    Interpolate,
    Literal,
    Negate,
    Read as BindingRead,
    Scalar as Numeric,
    Start,
    TypeTest,
    Wait,
} from "../../core/bodies/expressions.js";
import { pause } from "../frame/occurrences.js";
import type { Target } from "../../core/operations/call.js";
import { Arena } from "../../base/identity/arena.js";
import { Background } from "../../core/operations/control.js";
import { Copy } from "../../core/operations/transfer.js";
import { Convert as ConvertPhase } from "../../core/bodies/structure.js";
import { Origin, roleTransfer, roleWritten } from "../../core/storage/origin.js";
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
import { Error, is, move, type owned, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import {
    kindAbsence,
    kindTask,
    kindVariable,
    kindApplication,
    kindString,
    kindUnion,
    kindVoid,
} from "../../types/domains/domains.js";
import { ownedPassing, readPassing, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    ArrayValue,
    ListValue,
    RecordSource,
    RecordValue,
    ArrowValue,
    Awaiting,
    Joining,
    QuotedRead,
    ResourceCall,
    Tested,
    Calculation,
    Comparison,
    Conversion,
    ScalarView,
    DefaultObject,
    DirectCall,
    ErrorValue,
    FunctionReference,
    ModuleRead,
    Required,
    Negation,
    OpenCalculation,
    Read,
    IdentityRead,
    StaticRead,
    Shown,
    type TypedExpression,
    UnaryCalculation,
    ValueCall,
} from "../../typing/rows/expressions.js";
import { buildArray, Fill, Snapshot } from "./arrays.js";
import { close } from "./closures.js";
import { presentArm } from "./coalesce.js";
import { emptyObject, quotedInput } from "../frame/construction.js";
import { Segment } from "../places/places.js";
import { buildRecord, type Spread, takeFields } from "./records.js";
import { deliver, read } from "../places/transfers.js";
import { invoke, invokeValue, required } from "../calls/calls.js";
import { createError } from "../frame/errors.js";
import type { ArmResult, Fork } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";
import { join, partsOf } from "../calls/joining.js";
import { show } from "../calls/interfaces.js";
import { binary, unary } from "../values/operators.js";
import { operate } from "./resources.js";
import { wait } from "./suspension.js";
import { tested, widen } from "../places/unions.js";
import { constant, resultOfExpression, stored } from "../values/values.js";
import { CloneInput, Finish, IndexInput, Visit } from "./tasks.js";

type Kind = ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation;

function end(frame: mut<Frame>, visit: Visit, kind: owned<Kind>): void {
    finishKind(frame, visit, move(kind), true);
}

export function finishKind(frame: mut<Frame>, visit: Visit, kind: owned<Kind>, returns: boolean): void {
    const decision = visit.tested && returns ? frame.builder.decision() : null;
    frame.occurrences.endExpression(frame.builder, move(kind), visit.mode ?? ownedPassing, decision);
}

export function finishTest(frame: mut<Frame>, visit: Visit, check: Tested, acquire: Point | null): void {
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
    end(frame, visit, new TypeTest<Child>(input, move(types)));
}

// The value of a constant local. The type of the local can be a union that has the type of the value as an arm.
function given(frame: mut<Frame>, row: TypedExpression, value: Scalar | string, visit: Visit): Taken | null {
    const wide = frame.targets.kind(row.type).same(kindUnion);
    const type = wide ? frame.targets.primitive(is<string>(value) ? kindString : value.kind) : row.type;
    const id = constant(frame, type, value);
    const result = widen(frame, row, type, row.type, id);
    end(frame, visit, new Literal(id, null));
    return result;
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

// A completed expression leaves one value on the stack, including a null for void or no return.
export class Results {
    private values: List<Taken | null>;
    private spreads: List<Spread>;
    private lists: List<List<ConstructionPart<Child>>>;

    constructor() {
        this.values = createList<Taken | null>();
        this.spreads = createList<Spread>();
        this.lists = createList<List<ConstructionPart<Child>>>();
    }

    put(this: mut<Results>, value: Taken | null): void {
        appendRow(this.values, value);
    }

    take(this: mut<Results>): Taken | null {
        return popRow(this.values);
    }
    peek(): Taken | null {
        return rowAt(this.values, rowCount(this.values) - 1);
    }
    stopped(): boolean {
        return rowCount(this.values) !== 0 && this.peek() === null;
    }
    single(this: mut<Results>): Taken | null {
        if (rowCount(this.values) !== 1) {
            throw new Error("Unexpected number of expression results");
        }
        return popRow(this.values);
    }

    beginList(this: mut<Results>): void {
        appendRow(this.lists, createList<ConstructionPart<Child>>());
    }
    fill(this: mut<Results>, frame: mut<Frame>, rows: TypedRows, task: Fill): void {
        const last = rowCount(this.lists) - 1;
        const made = task.apply(frame, rows, this.values, editRow(this.lists, last));
        this.put(made);
    }
    snapshot(frame: mut<Frame>, rows: TypedRows, segments: Arena<Segment>, task: IndexInput): Snapshot {
        return task.begin(frame, rows, segments, this.values);
    }
    present(
        this: mut<Results>,
        frame: mut<Frame>,
        rows: TypedRows,
        row: TypedExpression,
        fork: Fork,
    ): ArmResult | null {
        return presentArm(frame, rows, row, fork, this.values);
    }

    stop(
        this: mut<Results>,
        frame: mut<Frame>,
        row: TypedExpression,
        mode: PassingMode | null,
        initial: boolean,
    ): void {
        const count = frame.occurrences.remaining();
        for (let j: uint32 = 0; j < count; j += 1) {
            popRow(this.values);
        }
        if (is<ListValue>(row.meaning)) {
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
                frame.occurrences.stopConstruction(frame.builder, origin, row.type, move(made), mode ?? ownedPassing);
                this.put(null);
                return;
            }
        }
        frame.occurrences.stopExpression(frame.builder, mode ?? ownedPassing);
        this.put(null);
    }

    immediate(this: mut<Results>, frame: mut<Frame>, rows: TypedRows, row: TypedExpression, visit: Visit): boolean {
        const op = row.meaning;
        if (is<Scalar | OpenNumber | string>(op)) {
            const value = constant(frame, row.type, op);
            const lent = visit.mode !== null && visit.mode.read() && is<Scalar>(op) && op.kind.same(kindAbsence);
            const saved = lent ? stored(frame, row.node, row.type, value, readPassing) : null;
            this.put(saved === null ? value : saved.slot);
            end(frame, visit, new Literal(value, saved === null ? null : saved.at));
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
                const saved = slot ? stored(frame, row.node, row.type, value, mode) : null;
                this.put(saved === null ? value : saved.slot);
                end(frame, visit, new Literal(value, saved === null ? null : saved.at));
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
        }
        if (is<IdentityRead>(op)) {
            const value = frame.constants.add(new TypeKeyConstant(row.type, op.subject));
            this.put(value);
            end(frame, visit, new Literal(value, null));
            return true;
        }
        if (is<StaticRead>(op)) {
            const value = frame.constants.add(new StaticConstant(row.type, op.term));
            this.put(value);
            end(frame, visit, new Literal(value, null));
            return true;
        }
        if (is<QuotedRead>(op)) {
            const quote = quotedInput(frame, row, op);
            this.put(deliver(frame, row.node, quote.result, visit.mode, new Observe()));
            end(frame, visit, new OpenQuotation(quote.quotation));
            return true;
        }
        if (is<DefaultObject>(op)) {
            const result = emptyObject(frame, row);
            const binding = frame.builder.binding(result);
            const complete = frame.builder.point(new Complete());
            frame.emitAt(new Origin(row.node, roleWritten), new Completed(result), complete);
            this.put(deliver(frame, row.node, result, visit.mode, new Observe()));
            end(frame, visit, new Construct<Child>(binding, createList<ConstructionPart<Child>>(), complete));
            return true;
        }
        if (is<ArrowValue>(op)) {
            const closure = close(frame, rows, visit.id, op);
            this.put(deliver(frame, row.node, closure.result, visit.mode, new Observe()));
            const captures = frame.occurrences.children(op.count, closure.handoff);
            const body = frame.closure(op.arrow);
            end(frame, visit, new FunctionValue<Child>(body, move(captures), closure.handoff));
            return true;
        }
        if (is<FunctionReference>(op)) {
            const target = frame.targets.target(op.target);
            const value = frame.constants.add(new CallableConstant(row.type, target));
            this.put(value);
            end(frame, visit, new Literal(value, null));
            return true;
        }
        return false;
    }

    private call(
        this: mut<Results>,
        frame: mut<Frame>,
        rows: TypedRows,
        visit: Visit,
        op: DirectCall | ValueCall | ResourceCall | ErrorValue | CloneInput,
    ): void {
        const row = rows.expressions.at(visit.id);
        let answer: Invoked;
        let count: uint32 = 1;
        let receiver = false;
        if (is<DirectCall>(op)) {
            answer = invoke(frame, rows, row, op, this.values);
            count = op.count;
            receiver = op.target.header.receiver !== null;
        } else if (is<ValueCall>(op)) {
            answer = invokeValue(frame, row, rows.expressions.at(op.callee).type, op, this.values);
            count = op.count;
        } else if (is<ResourceCall>(op)) {
            answer = operate(frame, rows, visit.id, op, this.values);
            count = op.count;
        } else if (is<ErrorValue>(op)) {
            answer = createError(frame, row, popRow(this.values), op.native);
        } else {
            const value = popRow(this.values);
            const meaning = row.meaning;
            const source = is<ScalarView>(meaning) ? rows.expressions.at(meaning.operand).type : row.type;
            const input = is<Id<Constant>>(value) ? stored(frame, row.node, source, value, readPassing).slot : value;
            const output = input === null ? null : frame.temporary(row.type);
            answer = invokeUnary(frame, new Origin(row.node, roleTransfer), op.target, output, input);
        }
        const slot = answer.result;
        this.put(deliver(frame, row.node, slot, visit.mode, new Observe()));
        const kind = answer.expression(frame, count, receiver);
        finishKind(frame, visit, move(kind), slot !== null);
        if (visit.statement && slot !== null) {
            background(frame, row, slot);
        }
    }

    private presence(
        this: mut<Results>,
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
        finishTest(frame, visit, check, acquire);
    }

    finish(this: mut<Results>, frame: mut<Frame>, rows: TypedRows, task: Finish | CloneInput): void {
        if (is<CloneInput>(task)) {
            this.call(frame, rows, task.visit, task);
            return;
        }
        const visit = task.visit;
        const row = rows.expressions.at(visit.id);
        const op = row.meaning;
        let value: Taken | null = null;
        let prepared: Point | null = null;
        if (is<DirectCall | ValueCall | ResourceCall | ErrorValue>(op)) {
            this.call(frame, rows, visit, op);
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
            const transfer = frame.builder.point(new Acquire());
            const input = frame.occurrences.child(transfer);
            const task = frame.endOperand(new Origin(row.node, roleWritten), transfer, popRow(this.values));
            const waiting = pause(frame.builder);
            const result = wait(frame, row, task, waiting);
            this.put(deliver(frame, row.node, result, visit.mode, new Observe()));
            end(frame, visit, new Wait<Child, Pause>(input, waiting));
            return;
        } else if (is<Shown>(op)) {
            const result = show(frame, row, rows.expressions.at(op.source).type, popRow(this.values));
            if (result !== null) {
                value = result.slot;
                prepared = result.at;
            }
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
        } else if (is<ScalarView>(op)) {
            const source = rows.expressions.at(op.operand).type;
            const incoming = popRow(this.values);
            if (incoming !== null) {
                const input = is<Id<Constant>>(incoming) ? stored(frame, row.node, source, incoming, ownedPassing).slot : incoming;
                const output = frame.temporary(row.type);
                const point = frame.builder.point(new ConvertPhase());
                const place = frame.builder.place(input);
                frame.emitAt(new Origin(row.node, roleTransfer), new Copy(output, place), point);
                value = output;
                prepared = point;
            }
        } else if (is<Read>(op)) {
            value = popRow(this.values);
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
            const result = binary(frame, row, popRow(this.values), right);
            if (result !== null) {
                value = result.slot;
                prepared = result.at;
            }
        } else {
            const result = unary(frame, row, popRow(this.values));
            if (result !== null) {
                value = result.slot;
                prepared = result.at;
            }
        }
        this.put(deliver(frame, row.node, value, visit.mode, new Observe()));
        this.record(frame, rows, visit, prepared);
    }

    private record(frame: mut<Frame>, rows: TypedRows, visit: Visit, prepared: Point | null): void {
        const row = rows.expressions.at(visit.id);
        const op = row.meaning;
        if (is<Tested>(op)) {
            finishTest(frame, visit, op, null);
        } else if (is<Joining>(op)) {
            const count = partsOf(rows, visit.id).count();
            const parts = frame.occurrences.children(count, frame.builder.point(new HandoffPhase()));
            end(frame, visit, new Interpolate<Child>(move(parts)));
        } else {
            const take = prepared === null ? frame.builder.point(new Observe()) : prepared;
            const left = frame.occurrences.child(take);
            if (is<Comparison>(op)) {
                const right = frame.occurrences.child(take);
                end(frame, visit, new Compare<Child>(left, op.relation, op.subject, right));
            } else if (is<Calculation>(op)) {
                const right = frame.occurrences.child(take);
                end(frame, visit, new Numeric<Child>(left, op.operation, right, take));
            } else if (is<UnaryCalculation>(op)) {
                end(frame, visit, new Numeric<Child>(left, op.operation, null, take));
            } else if (is<OpenCalculation>(op)) {
                const right = op.right === null ? null : frame.occurrences.child(take);
                end(frame, visit, new OpenScalar(op.operation, left, right));
            } else if (is<Negation>(op)) {
                end(frame, visit, new Negate<Child>(left));
            } else if (is<ScalarView>(op)) {
                end(frame, visit, new Cast<Child>(left, null, null));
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
}
