import { initialize } from "./cleanup/ends.js";
import { emptyObject } from "./values/place.js";
import { keywordThis, TruthLiteral } from "../tree/literal.js";
import { widthOf } from "@types/domains/numbers";
import { require128 } from "./values/number.js";
import { kindTask } from "@types/domains/domains";
import { siteOf } from "@program/targets/refusal";
import type { InstanceKey } from "@core/storage/key";
import { Id } from "@base/identity/id";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import { IdList } from "@base/identity/list";
import type { BindingRef, StatementRef } from "@core/bodies/structure";
import { CloseBody, Protected, ReturnValue, Sequence, type StatementKind, ThrowValue } from "@core/bodies/statements";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    type Signature,
    type SelectedBody,
    AsyncSequence,
    ConstructorBody,
    Executor,
    SequenceBody,
    Task,
} from "@program/targets/control/bodies";
import { cell } from "../layout/loans/forms.js";
import { replaceable } from "../layout/model/shape.js";
import {
    runtimeGuardInputs,
    runtimeGuardSequence,
    runtimeObserved,
    runtimeLibraryExecutor,
} from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { Anonymous, Arrow, Assign, type Expression } from "../tree/expression.js";
import { operatorCoalesce } from "../tree/operator.js";
import {
    asyncGeneratorRoutine,
    asyncRoutine,
    generatorRoutine,
    plainRoutine,
    Routine,
    type RoutineForm,
} from "../tree/routine.js";
import { Constant, Return } from "../tree/statement.js";
import { inputNote } from "./attributes.js";
import { nativeLimits } from "./cleanup/ordered.js";
import { Stored } from "./frame/address.js";
import { constructed, declare } from "./frame/declarations.js";
import { Homes, fromOrigin } from "./frame/bindings.js";
import { binary, invoke, invokeMember, list, nothing, reference } from "./frame/expression.js";
import { Frame } from "./frame/frame.js";
import { annotate, type Link } from "./frame/link.js";
import { declarationNote } from "../tree/mark.js";
import { Source } from "./frame/source.js";
import { writeStatement } from "./statements/statement.js";
import { closeUnopened } from "./suspension/close.js";

// Whether control can go on after the statement. A return of a constructor also reaches the end of the body in the facts,
// so the last statement decides.
function continues(source: Source, id: StatementRef): boolean {
    const row = source.body.statement(id);
    if (!row.reachable) {
        return true;
    }
    const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = row.kind;
    if (is<Sequence>(kind)) {
        const count = rowCount(kind.children);
        return count === 0 || continues(source, rowAt(kind.children, count - 1));
    }
    if (is<Protected>(kind)) {
        const handler = kind.handler;
        const last = kind.finalizer;
        const passes = last === null || continues(source, last);
        return passes && (continues(source, kind.body) || (handler !== null && continues(source, handler.body)));
    }
    return !is<ReturnValue<Use> | ThrowValue<Use> | CloseBody>(kind);
}

function parameter(
    frame: mut<Frame>,
    source: Source,
    inputs: mut<IdList<Binding>>,
    id: BindingRef,
    index: uint32,
): void {
    const base = frame.homes.name(id);
    const row = source.body.binding(id);
    let actual = base;
    if (cell(source.program.types, row)) {
        const named = fromOrigin(frame.link, row.name, row.names);
        const incoming = frame.link.tree.bindings.add(named);
        inputs.append(incoming);
        actual = incoming;
        let values = new IdList<Expression>();
        values.append(reference(frame.link.tree, incoming));
        const box = list(frame.link.tree, values);
        frame.statement(new Constant(base, box));
    } else {
        inputs.append(base);
        const key = frame.homes.key(id);
        if (key !== null) {
            inputs.append(frame.homes.keyName(id));
        }
    }
    inputNote(frame.link.tree, source, index, actual);
    const receiver = source.body.signature.receiver;
    if (receiver !== null && receiver.position === id.position) {
        const owner = source.program.classLayout(row.type);
        if (owner !== null) {
            const site = siteOf(source.program, owner.origin);
            if (
                site.start === row.site.start &&
                site.end === row.site.end &&
                site.source === row.site.source &&
                site.instance === row.site.instance
            ) {
                return;
            }
        }
    }
    annotate(frame.link.tree, source.program, row.site, declarationNote, actual.position);
}

function parameters(frame: mut<Frame>, source: Source): IdList<Binding> {
    const signature: borrow<Signature> = source.body.signature;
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
        const keys = frame.link.tree.bindings.add(new Binding("keyOut", 1));
        frame.outputKey = keys;
        inputs.append(keys);
    }
    for (let i: uint32 = 0; i < rowCount(signature.implicit); i += 1) {
        const input = rowAt(signature.implicit, i);
        if (is<Executor>(input.purpose)) {
            const executor = frame.homes.name(input.binding);
            inputs.append(executor);
            frame.executor = executor;
            if (source.program.main === null) {
                const owner = reference(frame.link.tree, executor);
                const fallback = frame.link.invoke(runtimeLibraryExecutor, new IdList<Expression>());
                const value = binary(frame.link.tree, operatorCoalesce, owner, fallback);
                const assign = frame.link.tree.addExpression(new Assign(owner, value));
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

function observeInputs(frame: mut<Frame>, source: Source): void {
    const owner = source.body.id;
    if (!is<Id<InstanceKey>>(owner) || !frame.link.links.published(owner)) {
        return;
    }
    const signature: borrow<Signature> = source.body.signature;
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        const id = rowAt(signature.parameters, i);
        const input = source.body.binding(id);
        const domain = source.program.types.kind(input.type).domain();
        if (domain !== null && widthOf(domain) === 128) {
            const checked = require128(frame.link, domain, frame.homes.value(id));
            frame.effect(checked);
        }
        if (input.mode.owned() && source.program.types.kind(input.type).same(kindTask)) {
            const observed = frame.link.invoke1(runtimeObserved, frame.homes.value(id));
            frame.effect(observed);
        }
    }
}

export function writeBody(link: mut<Link>, source: Source): Anonymous {
    const body: borrow<SelectedBody> = source.body;
    link.from(source.program, body.definition.site);
    const homes = new Homes(link, source);
    let frame = new Frame(link, move(homes), nativeLimits(source), body.emission(source.cleanup));
    const creation = frame.link.creation();
    const pending: Id<Binding> | null = creation === null ? null : creation.pending;
    if (pending !== null) {
        const flag = reference(frame.link.tree, pending);
        const taken = frame.link.tree.addExpression(new TruthLiteral(false));
        const write = frame.link.tree.addExpression(new Assign(flag, taken));
        frame.effect(write);
    }
    const inputs = parameters(frame, source);
    const params = frame.link.tree.bindings.run(inputs);
    frame.enter();
    initialize(frame, source);
    const signature: borrow<Signature> = body.signature;
    for (let i: uint32 = 0; i < rowCount(signature.homes); i += 1) {
        const pair = rowAt(signature.homes, i);
        const incoming = new Stored(frame.homes.value(pair.input), frame.homes.key(pair.input));
        const local = body.binding(pair.home);
        const input = body.binding(pair.input);
        if (
            !local.mutable &&
            !local.storage.addressRequired &&
            !cell(source.program.types, local) &&
            !cell(source.program.types, input) &&
            local.type.same(input.type) &&
            incoming.key === null &&
            frame.homes.key(pair.home) === null &&
            frame.link.tree.isName(incoming.value) &&
            !source.layout.releasing.has(local.type)
        ) {
            frame.homes.alias(pair.home, incoming.value, null, incoming.value);
        } else {
            declare(frame, source, pair.home, incoming);
        }
    }
    observeInputs(frame, source);
    const eager = frame.leave();
    for (let i: uint32 = 0; i < eager.count(); i += 1) {
        frame.include(eager.at(i));
    }
    frame.enter();
    const initial: borrow<Suspension | null> = body.initial;
    if (initial !== null) {
        closeUnopened(frame, source, initial);
    }
    const owed = frame.leave();
    const native = routineForm(source);
    const wrap = native.star && (owed.count() !== 0 || eager.count() !== 0 || pending !== null);
    if (wrap) {
        frame.enter();
    }
    const form = body.form;
    const made = constructed(frame, source);
    const plain = made !== null;
    if (is<ConstructorBody>(form) && (plain || cell(source.program.types, body.binding(form.receiver)))) {
        const initial = plain
            ? emptyObject(frame, source, body.binding(form.receiver).type)
            : frame.link.tree.addExpression(keywordThis);
        declare(frame, source, form.receiver, new Stored(initial, null));
    }
    writeStatement(frame, source, body.root);
    if (frame.link.refusal(source.program) === null) {
        frame.emission.check();
    }
    if (made !== null && continues(source, body.root)) {
        frame.statement(new Return(made));
    }
    if (!wrap) {
        const result = frame.finish();
        return new Anonymous(native, new Routine(params, result));
    }
    const bodyItems = frame.leave();
    const result = frame.link.tree.block(bodyItems);
    const none = frame.link.tree.bindings.run(new IdList<Binding>());
    let open = frame.link.tree.addExpression(new Anonymous(native, new Routine(none, result)));
    const self = body.signature.receiver;
    if (self !== null && source.layout.classes.method(body.number)) {
        let receiver = new IdList<Expression>();
        receiver.append(frame.homes.value(self));
        open = invokeMember(frame.link.tree, open, "bind", receiver);
    }
    let args = new IdList<Expression>();
    let iterator: Id<Expression>;
    if (owed.count() === 0) {
        iterator = invoke(frame.link.tree, open, args);
    } else {
        const end = frame.link.tree.block(owed);
        if (native.waits) {
            args.append(nothing(frame.link.tree));
        }
        args.append(open);
        args.append(frame.link.tree.addExpression(new Arrow(new Routine(none, end), false, false)));
        iterator = frame.link.invoke(native.waits ? runtimeGuardInputs : runtimeGuardSequence, args);
    }
    frame.statement(new Return(iterator));
    const wrapped = frame.finish();
    return new Anonymous(plainRoutine, new Routine(params, wrapped));
}
