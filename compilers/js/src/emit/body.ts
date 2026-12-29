import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import { is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { AsyncSequence, ConstructorBody, type Domain, Executor, SequenceBody, Task } from "@program/targets/control/bodies";
import type { Layout } from "../layout/layout.js";
import { cell } from "../layout/loans/forms.js";
import { replaceable } from "../layout/model/shape.js";
import { runtimeGuardInputs, runtimeLibraryExecutor } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { Anonymous, Arrow, Assign, type Expression, type FieldValue } from "../tree/expression.js";
import { operatorCoalesce } from "../tree/operator.js";
import { asyncGeneratorRoutine, asyncRoutine, generatorRoutine, plainRoutine, Routine, type RoutineForm } from "../tree/routine.js";
import { Constant, Return } from "../tree/statement.js";
import { inputNote } from "./attributes.js";
import { projectCleanup } from "./cleanup/entries.js";
import { Homes, named } from "./frame/bindings.js";
import { binary, list, nothing, object, reference, returning } from "./frame/expression.js";
import { Frame } from "./frame/frame.js";
import type { Link } from "./frame/link.js";
import { selectedBody, Source } from "./frame/source.js";
import { writeStatement } from "./statements/statement.js";
import { closeUnopened } from "./suspension/close.js";

function parameter(
    frame: mut<Frame>, source: Source, inputs: mut<IdList<Binding>>, id: BindingRef, index: uint32,
): void {
    const base = named(frame.link, frame.homes.base(id));
    const row = source.body.binding(id);
    if (cell(row)) {
        const incoming = frame.link.tree.bindings.add(new Binding(row.name));
        inputs.append(incoming);
        inputNote(frame.link.tree, source, index, incoming);
        let values = new IdList<Expression>();
        values.append(reference(frame.link.tree, incoming));
        const box = list(frame.link.tree, values);
        frame.statement(new Constant(base, box));
    } else {
        inputs.append(base);
        inputNote(frame.link.tree, source, index, base);
        const key = frame.homes.key(id);
        if (key !== null) {
            inputs.append(named(frame.link, key));
        }
    }
}

function parameters(frame: mut<Frame>, source: Source): IdList<Binding> {
    const signature = source.body.signature;
    let inputs = new IdList<Binding>();
    const receiver = signature.receiver;
    if (receiver !== null && !source.layout.classes.method(source.body.number)) {
        parameter(frame, source, inputs, receiver, 0);
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        const id = rowAt(signature.parameters, i);
        parameter(frame, source, inputs, id, receiver === null ? i : i + 1);
    }
    const result = signature.result;
    if (replaceable(source.program.types, result.type, result.mode.local())) {
        const keys = frame.link.tree.bindings.add(new Binding("keys"));
        frame.outputKey = keys;
        inputs.append(keys);
    }
    for (let i: uint32 = 0; i < rowCount(signature.implicit); i += 1) {
        const input = rowAt(signature.implicit, i);
        if (is<Executor>(input.purpose)) {
            const executor = named(frame.link, frame.homes.base(input.binding));
            inputs.append(executor);
            frame.executor = executor;
            if (source.program.main === null) {
                const owner = reference(frame.link.tree, executor);
                const fallback = frame.link.invoke(runtimeLibraryExecutor, new IdList<Expression>());
                const value = binary(frame.link.tree, operatorCoalesce, owner, fallback);
                const assign = frame.link.tree.expressions.add(new Assign(owner, value));
                frame.effect(assign);
            }
        }
    }
    return move(inputs);
}

export function routineForm(source: Source): RoutineForm {
    const form = source.body.form;
    if (is<Task>(form)) {
        return asyncRoutine;
    }
    if (is<AsyncSequence>(form)) {
        return asyncGeneratorRoutine;
    }
    return is<SequenceBody>(form) ? generatorRoutine : plainRoutine;
}

export function writeBody(link: mut<Link>, program: Program, layout: Layout, number: uint32, domain: Domain): Routine {
    const body = selectedBody(layout.selection, number, domain);
    const source = new Source(program, layout, body);
    link.from(program, body.definition.site);
    const homes = new Homes(link, source);
    const cleanup = projectCleanup(body, homes);
    let frame = new Frame(link, move(homes), move(cleanup));
    const inputs = parameters(frame, source);
    const params = frame.link.tree.bindings.run(inputs);
    frame.enter();
    const initial = body.initial;
    if (initial !== null) {
        closeUnopened(frame, source, initial);
    }
    const owed = frame.leave();
    const form = body.form;
    const plain = is<ConstructorBody>(form) && layout.classes.maker(body.signature.result.type) === null;
    if (plain && is<ConstructorBody>(form)) {
        const receiver = named(frame.link, frame.homes.base(form.receiver));
        const empty = object(frame.link.tree, new IdList<FieldValue>());
        frame.statement(new Constant(receiver, empty));
    }
    writeStatement(frame, source, body.root);
    if (plain && is<ConstructorBody>(form)) {
        frame.statement(new Return(frame.homes.value(form.receiver)));
    }
    const result = frame.finish();
    if (owed.count() === 0) {
        return new Routine(params, result);
    }
    const end = frame.link.tree.block(owed);
    const none = frame.link.tree.bindings.run(new IdList<Binding>());
    let args = new IdList<Expression>();
    args.append(nothing(frame.link.tree));
    args.append(frame.link.tree.expressions.add(new Anonymous(routineForm(source), new Routine(none, result))));
    args.append(frame.link.tree.expressions.add(new Arrow(new Routine(none, end), false, false)));
    const guarded = frame.link.invoke(runtimeGuardInputs, args);
    const wrapped = returning(frame.link.tree, guarded);
    return new Routine(params, wrapped);
}
