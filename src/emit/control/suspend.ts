import { IdList } from "@base/identity/list";
import { runtimeBackground, runtimeGuardInputs } from "../../runtime/catalog.js";
import { Await, Background, type Control, Start, Yield } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { asyncSequenceForm, type BodyForm, sequenceForm, taskForm } from "@core/bodies/function";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { operatorAwait } from "../../tree/operator.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Anonymous, Arrow, type Expression, Unary, YieldValue } from "../../tree/expression.js";
import { asyncGeneratorRoutine, asyncRoutine, generatorRoutine, plainRoutine, Routine, type RoutineForm } from "../../tree/routine.js";
import { Constant, Evaluate, Return, type Statement } from "../../tree/statement.js";
import { type Closing, initialClose } from "./closing.js";
import type { Projection } from "@program/targets/control/releases";
import { type ExpressionId, invoke, member, nothing, reference, returning } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import type { Link } from "../frame/link.js";
import { incoming, Stored } from "../values/place.js";
import { releaser } from "../releases/release.js";
import { give } from "../slots/result.js";
import type { Source } from "../frame/source.js";

// A function of the output: what is written after `function`.
export class Written implements ImplicitlyCopyable {
    readonly form: RoutineForm;
    readonly routine: Routine;

    constructor(form: RoutineForm, routine: Routine) {
        this.form = form;
        this.routine = routine;
    }
}

// Whether a sequence that is closed before its first request has something to release. Then its body begins with a `yield`.
function prepared(source: Source, projection: Projection): boolean {
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        if (is<Start>(source.code.body.row(id).operation)) return starts(source, projection, id);
    }
    return false;
}

function starts(source: Source, projection: Projection, id: OperationId): boolean {
    const close = initialClose(source.code, id);
    return close !== null && projection.matters(close);
}

export function waits(operation: Control): boolean { return is<Start | Await | Background | Yield>(operation); }

// Only a synchronous generator enters the cleanup region before its first request.
export function start(frame: mut<Frame>, source: Source, projection: Projection, id: OperationId): void {
    if (!source.form.waits && starts(source, projection, id)) wait(frame, null);
}

export function suspend(frame: mut<Frame>, source: Source, homes: Homes, closing: Closing, id: OperationId): void {
    const operation = source.code.body.row(id).operation;
    if (is<Yield>(operation)) {
        const value = incoming(frame, source, operation.value, false).value;
        if (closing.marks(id)) closing.give(frame, value);
        else wait(frame, value);
    } else if (is<Await>(operation)) {
        const task = incoming(frame, source, operation.task, false).value;
        const value = frame.link.tree.expressions.add(new Unary(operatorAwait, task));
        const result = operation.result;
        if (result !== null && homes.read(result)) give(frame, source, homes, result, new Stored(value, null));
        else frame.effect(value);
    } else throw new Error("Expected an await or a yield");
}

export function background(frame: mut<Frame>, source: Source, operation: Background): void {
    const task = incoming(frame, source, operation.value, false).value;
    const type = source.program.types.argument(source.slot(operation.value).type, 0);
    let inputs = new IdList<Expression>();
    inputs.append(task);
    if (source.layout.releasing.has(type)) inputs.append(releaser(frame.link, source.program, source.layout, type));
    const delivery = frame.link.invoke(runtimeBackground, inputs);
    frame.effect(delivery);
}

export function request(frame: mut<Frame>, sequence: ExpressionId, waits: boolean): ExpressionId {
    const callee = member(frame.link.tree, sequence, "next");
    const result = invoke(frame.link.tree, callee, new IdList<Expression>());
    return waits ? frame.link.tree.expressions.add(new Unary(operatorAwait, result)) : result;
}

function wait(frame: mut<Frame>, value: ExpressionId | null): void {
    const row = frame.link.tree.expressions.add(new YieldValue(value));
    frame.statement(new Evaluate(row));
}

// function* () { … }()
function generator(link: mut<Link>, body: Block): ExpressionId {
    const none = link.tree.bindings.run(new IdList<Binding>());
    const callee = link.tree.expressions.add(new Anonymous(generatorRoutine, new Routine(none, body)));
    return invoke(link.tree, callee, new IdList<Expression>());
}

function sequenceOf(link: mut<Link>, body: Block): Block {
    const value = generator(link, body);
    const binding = link.tree.bindings.add(new Binding("sequence"));
    const sequence = reference(link.tree, binding);
    const next = member(link.tree, sequence, "next");
    const first = invoke(link.tree, next, new IdList<Expression>());
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Constant(binding, value)));
    statements.append(link.tree.addStatement(new Evaluate(first)));
    statements.append(link.tree.addStatement(new Return(sequence)));
    return link.tree.block(statements);
}

// Both callbacks close over the original parameters. The guard chooses
// exactly one callback and drops both references before invoking it.
function guardedInputs(link: mut<Link>, routine: Routine, end: Block): Routine {
    const none = link.tree.bindings.run(new IdList<Binding>());
    let inputs = new IdList<Expression>();
    inputs.append(nothing(link.tree));
    inputs.append(link.tree.expressions.add(new Anonymous(asyncGeneratorRoutine, new Routine(none, routine.body))));
    inputs.append(link.tree.expressions.add(new Arrow(new Routine(none, end), false, false)));
    const guarded = link.invoke(runtimeGuardInputs, inputs);
    const body = returning(link.tree, guarded);
    return new Routine(routine.parameters, body);
}

// The function around a complete body.
export function around(link: mut<Link>, source: Source, projection: Projection, routine: Routine, end: Block | null): Written {
    const form: BodyForm = source.form;
    if (form.same(taskForm)) return new Written(asyncRoutine, routine);
    if (form.same(asyncSequenceForm)) {
        if (end === null) return new Written(asyncGeneratorRoutine, routine);
        return new Written(plainRoutine, guardedInputs(link, routine, end));
    }
    if (!form.same(sequenceForm)) return new Written(plainRoutine, routine);
    if (!prepared(source, projection)) return new Written(generatorRoutine, routine);
    return new Written(plainRoutine, new Routine(routine.parameters, sequenceOf(link, routine.body)));
}
