import { protocolChanges } from "../frame/origins.js";
import type { ClosureKey } from "@core/storage/key";
import type { Frame, Home } from "../frame/frame.js";
import { concreteField, flagField, heldChange, heldOf, holding } from "../frame/held.js";
import { captureIndex, inputFor } from "../../selection/frames.js";
import { fieldForm } from "../frame/bindings.js";
import { capturedName, captureName, environmentPointer } from "./environment.js";
import {
    load,
    truth,
    method0,
    invoke3,
    integer,
    invoke,
    invoke0,
    invoke1,
    member,
    method1,
    named,
    reference,
    take,
    typeValue,
    type ExpressionId,
} from "../frame/expression.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { type ImplicitlyCopyable, type borrow, is, type uint32, type mut } from "@platform/core";
import { terminalScope, writeTerminal } from "../cleanup/ordered.js";
import { plainType } from "../../layout/shape.js";
import { copiedRead, settle } from "../expressions/places.js";
import {
    runtimeStartTask,
    runtimeBase,
    runtimeFailure,
    runtimeMakeframe,
    runtimeRunframe,
    runtimeStep,
    runtimeStepped,
    runtimeSuspended,
    runtimePlaceat,
} from "../../runtime/catalog.js";
import { Specialize, receiver, type Expression } from "../../tree/expression.js";
import { type Signature, Task, type SelectedBody } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import type { Reading } from "../frame/source.js";
import { traversal } from "./traversal.js";
import { absent } from "../../tree/literal.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount, type List } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { Binding } from "../../tree/binding.js";
import { copyNever, ElementTrait, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import type { Run } from "../../tree/run.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { conventionChange, Outcome, type Type, type Parameter } from "../../tree/type.js";
import { applied, applied2, runtimeCall2 } from "../adapters/apply.js";
import { ending } from "../releases/ending.js";
import { readsCaptured, sourceRoutine } from "../routine.js";
import { writeStatement } from "../statements/statement.js";
import { initialClose } from "../suspension/resume.js";
import { closeLoan, frameInput, frameParameter } from "../frame/arguments.js";
import { cellInput, frameType, valueType } from "./typing.js";
import type { Link } from "../frame/link.js";
import { Routine } from "../../tree/routine.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";

export class FrameMethods implements ImplicitlyCopyable {
    readonly step: Routine;
    readonly close: Routine | null;
    // Whether the frame holds the address of its environment.
    readonly captured: boolean;
    constructor(step: Routine, close: Routine | null, captured: boolean) {
        this.step = step;
        this.close = close;
        this.captured = captured;
    }
}
export function activation(
    link: mut<Link>,
    reading: Reading,
    storage: List<Home>,
    fields: Uint32Vector,
    routines: FrameMethods,
): void {
    const body: borrow<SelectedBody> = reading.body;
    const step = routines.step;
    const inner = link.program.types.argument(body.signature.result.type, 0);
    let rows = new IdList<StructField>();
    const outer = link.inside;
    link.inside = true;
    const first = baseType(link, body);
    rows.append(link.tree.fields.add(new StructField("base", first)));
    for (let i: uint32 = 0; i < rowCount(reading.cleanup.regions); i += 1) {
        const region = rowAt(reading.cleanup.regions, i);
        if (region === null) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.initial); j += 1) {
            const initial = rowAt(region.initial, j);
            const flag = flagField(initial.guard.scope.position, initial.guard.position);
            const type = link.plain(intrinsicBool);
            rows.append(link.tree.fields.add(new StructField(flag, type)));
        }
    }
    for (let i: uint32 = 0; i < rowCount(storage); i += 1) {
        const field = rowAt(storage, i);
        if (fields.at(i) === 0 || field.field === null || field.type === null) {
            continue;
        }
        const row = rowAt(body.bindings, i);
        const type = fieldForm(link, row, field);
        rows.append(link.tree.fields.add(new StructField(field.field, type)));
    }
    const key = body.id;
    if (is<Id<ClosureKey>>(key) && routines.captured) {
        const type = environmentPointer(link, key);
        rows.append(link.tree.fields.add(new StructField(capturedName, type)));
    }
    link.inside = outer;
    let methods = new IdList<Method>();
    const action = is<Task>(body.form) ? new Method("step", conventionChange, null, step) : traversal(body, step);
    methods.append(link.tree.methods.add(action));
    const close = routines.close;
    if (close !== null) {
        methods.append(link.tree.methods.add(new Method("close", conventionChange, null, close)));
    }
    if (is<Task>(body.form) && link.layout.releasing.has(inner)) {
        const drop = dropping(link, body.number, inner);
        methods.append(link.tree.methods.add(drop));
    }
    const position = link.names.frames.number(body.number, null) - 1;
    const waits = link.names.frames.dispatched(link.program, link.layout, position);
    const bindingTrait = link.runtime(waits ? runtimeSuspended : runtimeStepped);
    let trait: ElementTrait | Id<Binding> = bindingTrait;
    if (waits) {
        const loan = closeLoan(link, body.number);
        const owner = frameInput(link, loan).type;
        const looped = link.layout.looped(body.number);
        const input = frameInput(link, looped).type;
        trait = new ElementTrait(bindingTrait, input, "StepInput", owner);
    }
    const mutableLoans = link.names.frames.origins.changing(body.number, false);
    const form = new StructForm(
        link.names.frames.origins.reading(body.number, false),
        protocolChanges(link, mutableLoans),
        copyNever,
        null,
        trait,
    );
    const name = link.frame(body.number);
    const members = link.tree.fields.run(rows);
    const all = link.tree.methods.run(methods);
    link.item(new StructItem(name, form, members, all, null));
}

function baseType(link: mut<Link>, body: SelectedBody): Id<Type> {
    const inner = link.program.types.argument(body.signature.result.type, 0);
    const value = valueType(link, inner);
    const binding = link.runtime(runtimeBase);
    return link.typeOf1(binding, value);
}
function dropping(link: mut<Link>, body: uint32, type: TypeId): Method {
    let inputs = new IdList<Parameter>();
    const demanding = closeLoan(link, body);
    const loop = frameParameter(link, inputs, demanding);
    const self = link.tree.addExpression(receiver);
    const field = member(link.tree, self, "base");
    const result = valueType(link, type);
    const binding = link.runtime(runtimeBase);
    const form = link.typeOf1(binding, result);
    const base = concreteField(link, form, field);
    const kept = member(link.tree, base, "value");
    const value = method0(link.tree, kept, "take");
    const statement = ending(link, type, value, demanding ? loop : null);
    let inside = new IdList<Statement>();
    inside.append(link.tree.addStatement(statement));
    const again = member(link.tree, base, "value");
    const test = method0(link.tree, again, "there");
    let statements = new IdList<Statement>();
    const taken = link.tree.block(inside);
    statements.append(link.tree.addStatement(new If(test, taken, null)));
    const error = link.runtimeType(runtimeFailure);
    const parameters = link.tree.parameters.run(inputs);
    return new Method(
        "drop",
        conventionChange,
        null,
        new Routine(parameters, new Outcome(null, error), link.tree.block(statements), false, null),
    );
}

function wrapper(reading: Reading, frame: mut<Frame>, inputs: Run<Parameter>, loop: ExpressionId | null): Routine {
    const body: borrow<SelectedBody> = reading.body;
    const form = frameType(frame.link, body.number);
    const base = baseType(frame.link, body);
    const sig: borrow<Signature> = body.signature;
    const init = typeValue(frame.link.tree, base);
    const head = invoke0(frame.link.tree, init);
    let ready = true;
    let args = new IdList<Expression>();
    args.append(named(frame.link.tree, "base", head));
    for (let i: uint32 = 0; i < rowCount(reading.cleanup.regions); i += 1) {
        const region = rowAt(reading.cleanup.regions, i);
        if (region === null) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(region.initial); j += 1) {
            const initial = rowAt(region.initial, j);
            const flag = flagField(initial.guard.scope.position, initial.guard.position);
            const input = truth(frame.link.tree, initial.initialRead && initial.value);
            args.append(named(frame.link.tree, flag, input));
        }
    }
    for (let i: uint32 = 0; i < rowCount(frame.storage); i += 1) {
        const field = rowAt(frame.storage, i);
        if (frame.fields.at(i) === 0 || field.type === null || field.field === null) {
            continue;
        }
        const environment = frame.environment;
        const captured = captureIndex(sig, i);
        if (environment !== null && !field.guarded && captured !== null) {
            const place = member(frame.link.tree, environment, captureName(captured));
            const key = body.id;
            const kept = is<Id<ClosureKey>>(key) && frame.link.layout.environments.kept(key, captured);
            const input = kept ? method0(frame.link.tree, place, "take") : place;
            args.append(named(frame.link.tree, field.field, input));
            continue;
        }
        const source = inputFor(sig, i);
        if (source !== null) {
            if (field.guarded) {
                ready = false;
            } else {
                const key = field.field;
                const value = wrapperInput(reading, frame, source, new BindingRef(body.owner, i));
                args.append(named(frame.link.tree, key, value));
                continue;
            }
        }
        const make = typeValue(frame.link.tree, field.type);
        const value = invoke0(frame.link.tree, make);
        args.append(named(frame.link.tree, field.field, value));
    }
    const outside = frame.environment;
    if (outside !== null && readsCaptured(frame, sig)) {
        const pointer = holding(frame.link, outside, heldChange);
        args.append(named(frame.link.tree, capturedName, pointer));
    }
    const makeFrame = typeValue(frame.link.tree, form);
    const value = invoke(frame.link.tree, makeFrame, args);
    const number = integer(frame.link.tree, frame.link.names.frames.number(body.number, null));
    if (ready && is<Task>(body.form)) {
        const argument = loop ?? frame.link.tree.addExpression(absent);
        const inner = frame.link.program.types.argument(sig.result.type, 0);
        const resultType = valueType(frame.link, inner);
        let types = new IdList<Type>();
        types.append(resultType);
        const run = frame.link.tree.types.run(types);
        const start = frame.link.runtime(runtimeStartTask);
        const callee = frame.link.tree.addExpression(new Specialize(start, run));
        const task = invoke3(frame.link.tree, callee, value, number, argument);
        frame.statement(new Return(task));
        const initial = frame.end();
        const from = frame.resultOrigin;
        return sourceRoutine(frame.link, body, inputs, initial, from);
    }
    const address = runtimeCall2(frame.link, runtimeMakeframe, value, number);
    const target = frame.temporary(address, false);
    for (let i: uint32 = 0; i < rowCount(frame.storage); i += 1) {
        if (frame.fields.at(i) === 0 || !rowAt(frame.storage, i).guarded) {
            continue;
        }
        const source = inputFor(sig, i);
        if (source !== null) {
            inputField(reading, frame, target, new BindingRef(body.owner, i), source);
        }
    }
    if (is<Task>(body.form)) {
        const argument = loop ?? frame.link.tree.addExpression(absent);
        const start = applied2(frame.link, runtimeRunframe, form, target, argument);
        frame.statement(new Evaluate(start, true));
    }
    const output = valueType(frame.link, sig.result.type);
    const type = typeValue(frame.link.tree, output);
    const result = invoke1(frame.link.tree, type, target);
    frame.statement(new Return(result));
    const code = frame.end();
    const from = frame.resultOrigin;
    return sourceRoutine(frame.link, body, inputs, code, from);
}
function inputField(
    reading: Reading,
    frame: mut<Frame>,
    target: ExpressionId,
    id: BindingRef,
    source: BindingRef,
): void {
    const field = rowAt(frame.storage, id.position).field;
    if (field === null || !rowAt(frame.storage, id.position).guarded) {
        return;
    }
    const input = wrapperInput(reading, frame, source, id);
    const form = frameType(frame.link, reading.body.number);
    const storage = applied(frame.link, runtimePlaceat, form, target);
    const place = member(frame.link.tree, storage, field);
    const fill = method1(frame.link.tree, place, "fill", input);
    frame.statement(new Evaluate(fill, true));
}
export function writeSuspended(reading: Reading, frame: mut<Frame>, inputs: Run<Parameter>): Routine {
    const entryLoop = frame.loop;
    const terminal = terminalScope(reading, frame);
    frame.terminal = terminal;
    const body: borrow<SelectedBody> = reading.body;
    let parameters = new IdList<Parameter>();
    const demanding = frame.link.layout.looped(body.number);
    const position = frame.link.names.frames.number(body.number, null) - 1;
    if (frame.link.names.frames.dispatched(reading.program, frame.link.layout, position)) {
        frame.loop = frameParameter(frame.link, parameters, demanding);
    }
    const initial: borrow<Suspension | null> = body.initial;
    if (initial !== null) {
        initialClose(reading, frame, initial);
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.homes); i += 1) {
        const init = rowAt(body.signature.homes, i);
        if (rowAt(frame.storage, init.home.position).field === null) {
            const from = frame.local(init.input);
            const value = copiedRead(reading, frame, body.binding(init.home).type, from, true);
            settle(reading, frame, init.home, value);
        }
    }
    writeStatement(reading, frame, body.root);
    const code = frame.end();
    const signature = frame.link.tree.parameters.run(parameters);
    const result = frame.link.runtimeType(runtimeStep);
    const failure = frame.link.runtimeType(runtimeFailure);
    const step = new Routine(signature, new Outcome(result, failure), code, false, null);
    let close: Routine | null = null;
    if (terminal !== null) {
        let closing = new IdList<Parameter>();
        frame.loop = frameParameter(frame.link, closing, demanding);
        frame.begin();
        writeTerminal(reading, frame, terminal);
        const block = frame.end();
        const params = frame.link.tree.parameters.run(closing);
        close = new Routine(params, new Outcome(null, failure), block, false, null);
    }
    const routines = new FrameMethods(step, close, frame.environment !== null && readsCaptured(frame, body.signature));
    activation(frame.link, reading, frame.storage, frame.fields, routines);
    frame.loop = entryLoop;
    frame.begin();
    return wrapper(reading, frame, inputs, entryLoop);
}

function wrapperInput(reading: Reading, frame: mut<Frame>, source: BindingRef, id: BindingRef): ExpressionId {
    const name = frame.name(source);
    const value = reference(frame.link.tree, name);
    const row = reading.body.binding(id);
    const input = reading.body.binding(source);
    const pointer = cellInput(frame.link, input.type, input.mode);
    if (source.position !== id.position) {
        const place = pointer ? load(frame.link.tree, value, false) : value;
        return copiedRead(reading, frame, row.type, place, true);
    }
    if (pointer) {
        return value;
    }
    if (!row.mode.owned()) {
        const held = heldOf(frame.link, row.declared, row.type, row.mode);
        return holding(frame.link, value, held);
    }
    return plainType(reading.program, row.type) ? value : take(frame.link.tree, value);
}
