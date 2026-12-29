import { widthOf } from "@types/domains/numbers";
import { require128 } from "../values/number.js";
import type { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { IdList } from "@base/identity/list";
import { kindTask } from "@types/domains/domains";
import { runtimeBackground, runtimeGuardInputs, runtimeObserved, runtimeTakeTask } from "../../runtime/catalog.js";
import { Await, Background, type Control, Start, Yield } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { asyncSequenceForm, type BodyForm, sequenceForm, taskForm } from "@core/bodies/function";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { operatorAwait } from "../../tree/operator.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Anonymous, Arrow, Assign, Element, type Expression, Unary, YieldValue } from "../../tree/expression.js";
import {
    asyncGeneratorRoutine,
    asyncRoutine,
    generatorRoutine,
    plainRoutine,
    Routine,
    type RoutineForm,
} from "../../tree/routine.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Caught, Constant, Evaluate, Protect, Return, type Statement } from "../../tree/statement.js";
import { initialClose } from "./closing.js";
import type { Projection } from "@program/targets/control/releases";
import { type ExpressionId, invoke, member, nothing, reference, returning } from "../frame/expression.js";
import { type Frame, receipt } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import type { Link } from "../frame/link.js";
import { incoming, Stored } from "../values/place.js";
import { releaser } from "../releases/release.js";
import { give, variable } from "../slots/result.js";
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

// Observe at the call, before a generator guard or the first suspension.
// A location has a second parameter for its key but owns no promise.
export function atEntry(link: mut<Link>, source: Source, routine: Routine): Routine {
    let rows = new IdList<Statement>();
    const inputs = source.code.body.inputs;
    const params = routine.parameters;
    let at: uint32 = 0;
    for (let i: uint32 = 0; i < inputs.count && at < params.count; i += 1) {
        const slot = source.code.body.at(inputs, i);
        const input = source.slot(slot);
        const kind = source.program.types.kind(input.type);
        const domain = kind.domain();
        if (domain !== null && widthOf(domain) === 128) {
            const binding = link.tree.bindings.item(params, at);
            let value = reference(link.tree, binding);
            if (source.addressed(slot)) {
                const key = link.tree.bindings.item(params, at + 1);
                const index = reference(link.tree, key);
                value = link.tree.expressions.add(new Element(value, index));
            }
            const checked = require128(link, domain, value);
            rows.append(link.tree.addStatement(new Evaluate(checked)));
        }
        if (input.content.owned() && kind.same(kindTask)) {
            const name = link.tree.bindings.item(params, at);
            const value = reference(link.tree, name);
            const observed = link.invoke1(runtimeObserved, value);
            rows.append(link.tree.addStatement(new Evaluate(observed)));
        }
        at += 1;
        if (source.addressed(slot)) {
            at += 1;
        }
    }
    if (rows.count() === 0) {
        return routine;
    }
    const body = routine.body;
    for (let i: uint32 = 0; i < body.count; i += 1) {
        rows.append(link.tree.identity(body, i));
    }
    return new Routine(params, link.tree.block(rows));
}

// Whether a sequence that is closed before its first request has something to release. Then its body begins with a `yield`.
function prepared(source: Source, projection: Projection): boolean {
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        if (is<Start>(source.code.body.row(id).operation)) {
            return starts(source, projection, id);
        }
    }
    return false;
}

function starts(source: Source, projection: Projection, id: OperationId): boolean {
    const close = initialClose(source.code, id);
    return close !== null && projection.matters(close);
}

export function waits(operation: Control): boolean {
    return is<Start | Await | Background | Yield>(operation);
}

// Only a synchronous generator enters the cleanup region before its first request.
export function start(frame: mut<Frame>, source: Source, projection: Projection, id: OperationId): void {
    if (!source.form.waits && starts(source, projection, id)) {
        wait(frame, null);
    }
}

export function suspend(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId): void {
    const operation = source.code.body.row(id).operation;
    if (is<Yield>(operation)) {
        const value = incoming(frame, source, operation.value, false).value;
        wait(frame, value);
    } else if (is<Await>(operation)) {
        const input = operation.task;
        const task = incoming(frame, source, input, false).value;
        const promise =
            source.layout.selection.driver.frame === null ? task : frame.link.invoke1(runtimeTakeTask, task);
        const value = frame.link.tree.expressions.add(new Unary(operatorAwait, promise));
        const result = operation.result;
        const read = result !== null && homes.read(result);
        const foreign = is<Id<Slot>>(input) && source.layout.outside.gives(source.slot(input).type);
        const delivered = foreign ? receive(frame, value, read) : value;
        if (delivered === null) {
            return;
        }
        if (result !== null && read) {
            give(frame, source, homes, result, new Stored(delivered, null));
        } else {
            frame.effect(delivered);
        }
    } else {
        throw new Error("Expected an await or a yield");
    }
}

// Catch at the await itself, before a finally can change the reason.
// A discarded result needs the same error path but no variable.
function receive(frame: mut<Frame>, value: ExpressionId, read: boolean): ExpressionId | null {
    const local = read ? variable(frame, "delivered", null) : null;
    const expression = local === null ? value : frame.link.tree.expressions.add(new Assign(local, value));
    let statements = new IdList<Statement>();
    statements.append(frame.link.tree.addStatement(new Evaluate(expression)));
    const block = frame.link.tree.block(statements);
    const attempt = receipt(frame.link, block);
    frame.statement(attempt);
    return local;
}

export function background(frame: mut<Frame>, source: Source, operation: Background): void {
    const task = incoming(frame, source, operation.value, false).value;
    const type = source.program.types.argument(source.slot(operation.value).type, 0);
    let inputs = new IdList<Expression>();
    inputs.append(task);
    inputs.append(releaser(frame.link, source.program, source.layout, type));
    inputs.append(frame.link.taskFrame(source.program, source.layout.selection.driver.frame));
    inputs.append(frame.executorValue());
    const delivery = frame.link.invoke(runtimeBackground, inputs);

    // Only a statement lacks a caller to receive a refused admission.
    const report = source.layout.selection.driver.report;
    if (report === null) {
        throw new Error("Missing selected task failure reporter");
    }
    let statements = new IdList<Statement>();
    statements.append(frame.link.tree.addStatement(new Evaluate(delivery)));
    const body = frame.link.tree.block(statements);
    const caught = frame.link.tree.bindings.add(new Binding("error"));
    const thrown = reference(frame.link.tree, caught);
    let args = new IdList<Expression>();
    args.append(frame.link.nativeError(thrown));
    args.append(frame.link.tree.expressions.add(new TruthLiteral(true)));
    if (source.layout.selection.needsExecutor(source.layout.selection.bodies.instance(report))) {
        args.append(frame.executorValue());
    }
    const binding = frame.link.instance(source.program, report);
    const callee = reference(frame.link.tree, binding);
    const call = invoke(frame.link.tree, callee, args);
    let handler = new IdList<Statement>();
    handler.append(frame.link.tree.addStatement(new Evaluate(call)));
    const block = frame.link.tree.block(handler);
    frame.statement(new Protect(body, new Caught(caught, block, null)));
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
export function around(
    link: mut<Link>,
    source: Source,
    projection: Projection,
    routine: Routine,
    end: Block | null,
): Written {
    const form: BodyForm = source.form;
    if (form.same(taskForm)) {
        return new Written(asyncRoutine, routine);
    }
    if (form.same(asyncSequenceForm)) {
        if (end === null) {
            return new Written(asyncGeneratorRoutine, routine);
        }
        return new Written(plainRoutine, guardedInputs(link, routine, end));
    }
    if (!form.same(sequenceForm)) {
        return new Written(plainRoutine, routine);
    }
    if (!prepared(source, projection)) {
        return new Written(generatorRoutine, routine);
    }
    return new Written(plainRoutine, new Routine(routine.parameters, sequenceOf(link, routine.body)));
}
