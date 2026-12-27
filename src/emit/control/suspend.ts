import { IdList } from "@base/identity/list";
import type { BodyRows } from "@core/bodies/body";
import { Call } from "@core/operations/call";
import { type Outline, Spot } from "@program/rows/outline";
import { frameBody } from "@program/targets/frames";
import { Await, Background, type Control, Start, Yield } from "@core/operations/control";
import { wayClosed } from "@core/bodies/edge";
import type { OperationId } from "@core/operations/operation";
import { asyncSequenceForm, type BodyForm, sequenceForm, taskForm } from "@core/bodies/function";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut } from "@platform/core";
import { operatorAwait } from "../../tree/operator.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Anonymous, type Expression, Unary, YieldValue } from "../../tree/expression.js";
import { asyncGeneratorRoutine, asyncRoutine, generatorRoutine, plainRoutine, Routine, type RoutineForm } from "../../tree/routine.js";
import { Constant, Evaluate, Return, type Statement } from "../../tree/statement.js";
import type { Closing } from "./closing.js";
import type { Exits } from "@program/targets/exits";
import { type ExpressionId, invoke, member, reference } from "../frame/expression.js";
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
function prepared(source: Source, exits: Exits): boolean {
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        if (is<Start>(source.code.body.rows.operations.at(id).operation)) return starts(source, exits, id);
    }
    return false;
}

function starts(source: Source, exits: Exits, id: OperationId): boolean {
    let next = exits.first(id);
    while (next !== null) {
        if (exits.matters(next) && source.code.facts.exits.at(next).edge.way.same(wayClosed)) return true;
        next = exits.after(next);
    }
    return false;
}

export function waits(operation: Control): boolean { return is<Start | Await | Background | Yield>(operation); }

// Only a synchronous generator enters the cleanup region before its first request.
export function start(frame: mut<Frame>, source: Source, exits: Exits, id: OperationId): void {
    if (!source.form.waits && starts(source, exits, id)) wait(frame, null);
}

export function suspend(frame: mut<Frame>, source: Source, homes: Homes, closing: Closing, id: OperationId): void {
    const operation = source.code.body.rows.operations.at(id).operation;
    if (is<Yield>(operation)) {
        const value = incoming(frame, source, operation.value, null).value;
        if (closing.marks(id)) closing.give(frame, value);
        else wait(frame, value);
    } else if (is<Await>(operation)) {
        const task = incoming(frame, source, operation.task, null).value;
        const value = frame.link.tree.expressions.add(new Unary(operatorAwait, task));
        const result = operation.result;
        if (result !== null && homes.read(result)) give(frame, source, homes, result, new Stored(value, null));
        else frame.effect(value);
    } else throw new Error("Expected an await or a yield");
}

// Only a direct async call is certain to make a fresh promise.
function fresh(source: Source, outline: Outline, id: OperationId, transfer: Background): boolean {
    const here = outline.spot(id);
    if (here.position === 0) return false;
    const rows: borrow<BodyRows> = source.code.body.rows;
    const previous = outline.operation(rows, new Spot(here.block, here.position - 1));
    const call = rows.operations.at(previous).operation;
    if (!is<Call>(call) || call.result === null || !call.result.same(transfer.value)) return false;
    return frameBody(source.program, source.layout.bodies, call) !== null;
}

export function background(frame: mut<Frame>, source: Source, outline: Outline, id: OperationId, operation: Background): void {
    const task = incoming(frame, source, operation.value, null).value;
    const type = source.program.types.argument(source.slot(operation.value).type, 0);
    const cleanup = source.layout.releasing.has(type);
    if (!cleanup && fresh(source, outline, id, operation)) {
        frame.effect(task);
        return;
    }
    // An earlier owner may have observed this promise. The continuation has no rejection handler.
    let inputs = new IdList<Expression>();
    if (cleanup) inputs.append(releaser(frame.link, source.program, source.layout, type));
    const then = member(frame.link.tree, task, "then");
    const delivery = invoke(frame.link.tree, then, inputs);
    frame.effect(delivery);
}

export function request(frame: mut<Frame>, sequence: ExpressionId): ExpressionId {
    const callee = member(frame.link.tree, sequence, "next");
    return invoke(frame.link.tree, callee, new IdList<Expression>());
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

// The function around a complete body.
export function around(link: mut<Link>, source: Source, exits: Exits, routine: Routine): Written {
    const form: BodyForm = source.form;
    if (form.same(taskForm)) return new Written(asyncRoutine, routine);
    if (form.same(asyncSequenceForm)) return new Written(asyncGeneratorRoutine, routine);
    if (!form.same(sequenceForm)) return new Written(plainRoutine, routine);
    if (!prepared(source, exits)) return new Written(generatorRoutine, routine);
    return new Written(plainRoutine, new Routine(routine.parameters, sequenceOf(link, routine.body)));
}
