// Lowering §32.3. ArcPointer owns the cell. Only claims keep its item alive.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import { type mut, type uint32 } from "@platform/core";
import { kindShared, kindWeak } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicBool, intrinsicOptional, intrinsicSelf, intrinsicUInt64 } from "../../tree/intrinsic.js";
import { copyNever, copyWritten, FunctionItem, Method, StructEnd, StructField, StructForm, StructItem } from "../../tree/item.js";
import { absent, IntegerLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, If, Inferred, Return, type Statement, While } from "../../tree/statement.js";
import { type Convention, conventionChange, conventionEnd, conventionMake, conventionNamed, conventionOwn, conventionRead,
    Outcome, Parameter, type Type } from "../../tree/type.js";
import { damaged } from "../adapters/runtime.js";
import { negated } from "../control/control.js";
import { binary, type ExpressionId, integer, invoke1, invoke2, load, member, method0, method1, method2,
    reference, take, text, truth, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { released } from "../releases/ending.js";
import { add, call } from "../releases/stepped.js";
import { cellOwner, cellPointer, cellType, loopParameter, releaseCellName, slotBinding, storedClaim, typeOf1, upgradeName, valueType } from "./typing.js";

function input(link: mut<Link>, inputs: mut<IdList<Parameter>>, name: string, convention: Convention, form: Id<Type>): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name));
    inputs.append(link.tree.parameters.add(new Parameter(convention, binding, form)));
    return reference(link.tree, binding);
}

function routine(link: mut<Link>, inputs: IdList<Parameter>, body: IdList<Statement>, result: Id<Type> | null, fails: boolean): Routine {
    const parameters = link.tree.parameters.run(inputs);
    const error = fails ? link.runtimeType(runtimeFailure) : null;
    return new Routine(parameters, new Outcome(result, error), link.tree.block(body), false, null);
}

function counter(link: mut<Link>): Id<Type> {
    const number = link.plain(intrinsicUInt64);
    const atomic = link.library("std.atomic", "Atomic");
    return typeOf1(link, atomic, number);
}

function when(link: mut<Link>, body: mut<IdList<Statement>>, test: ExpressionId, yes: IdList<Statement>): void {
    const block = link.tree.block(yes);
    add(link, body, new If(test, block, null));
}

function stop(link: mut<Link>, body: mut<IdList<Statement>>, test: ExpressionId, message: string): void {
    let yes = new IdList<Statement>();
    const reason = text(link.tree, message);
    const abort = damaged(link, reason);
    call(link, yes, abort);
    when(link, body, test, yes);
}

// On a miss Mojo writes the observed value back to expected. The host defaults
// for load, compare_exchange and fetch_sub are all sequentially consistent.
function acquisition(link: mut<Link>): void {
    let inputs = new IdList<Parameter>();
    const form = counter(link);
    const count = input(link, inputs, "count", conventionChange, form);
    let body = new IdList<Statement>();
    const initial = method0(link.tree, count, "load");
    const binding = link.tree.bindings.add(new Binding("expected"));
    add(link, body, new Inferred(binding, initial, false));
    const expected = reference(link.tree, binding);
    const zero = integer(link.tree, 0);
    const one = integer(link.tree, 1);
    const max = link.tree.expressions.add(new IntegerLiteral(4294967295, 4294967295, false));
    let step = new IdList<Statement>();
    const gone = binary(link.tree, operatorEqual, expected, zero);
    const no = truth(link.tree, false);
    let dead = new IdList<Statement>();
    add(link, dead, new Return(no));
    when(link, step, gone, dead);
    const full = binary(link.tree, operatorEqual, expected, max);
    stop(link, step, full, "Shared owner count exhausted");
    const sum = binary(link.tree, operatorAdd, expected, one);
    const next = link.tree.bindings.add(new Binding("desired"));
    add(link, step, new Inferred(next, sum, false));
    const desired = reference(link.tree, next);
    const acquired = method2(link.tree, count, "compare_exchange", expected, desired);
    let live = new IdList<Statement>();
    const yes = truth(link.tree, true);
    add(link, live, new Return(yes));
    when(link, step, acquired, live);
    const block = link.tree.block(step);
    add(link, body, new While(null, block));
    const name = link.common("acquire_shared_claim");
    const answer = link.plain(intrinsicBool);
    const action = routine(link, inputs, body, answer, false);
    link.item(new FunctionItem(name, action));
}

function claims(link: mut<Link>, pointer: ExpressionId): ExpressionId {
    const cell = load(link.tree, pointer, null);
    return member(link.tree, cell, "owners");
}

function acquire(link: mut<Link>, pointer: ExpressionId): ExpressionId {
    const binding = link.common("acquire_shared_claim");
    const name = reference(link.tree, binding);
    const count = claims(link, pointer);
    return invoke1(link.tree, name, count);
}

function cell(link: mut<Link>, payload: TypeId): void {
    let fields = new IdList<StructField>();
    const count = counter(link);
    link.inside = true;
    const form = valueType(link, payload);
    link.inside = false;
    const item = typeOf1(link, intrinsicOptional, form);
    fields.append(link.tree.fields.add(new StructField("owners", count)));
    fields.append(link.tree.fields.add(new StructField("item", item)));
    const self = link.tree.expressions.add(receiver);
    const field = member(link.tree, self, "item");
    const moved = take(link.tree, field);
    const empty = method0(link.tree, moved, "deinit_assert_empty");
    let body = new IdList<Statement>();
    call(link, body, empty);
    const end = routine(link, new IdList<Parameter>(), body, null, false);
    let methods = new IdList<Method>();
    methods.append(link.tree.methods.add(new Method("__deinit__", conventionEnd, null, end)));
    const name = link.common(concat("SharedCell_", decimal(payload.position)));
    const layout = new StructForm(link.layout.reads(payload), link.layout.changes(payload), copyNever, null, null);
    const rows = link.tree.fields.run(fields);
    const calls = link.tree.methods.run(methods);
    link.item(new StructItem(name, layout, rows, calls, null));
}

function initializing(link: mut<Link>, arc: Id<Type>, copy: boolean): Method {
    let inputs = new IdList<Parameter>();
    let body = new IdList<Statement>();
    const self = link.tree.expressions.add(receiver);
    const field = member(link.tree, self, "cell");
    if (copy) {
        const type = link.plain(intrinsicSelf);
        const other = input(link, inputs, "copy", conventionNamed, type);
        const pointer = member(link.tree, other, "cell");
        const ok = acquire(link, pointer);
        const failed = negated(link.tree, ok);
        stop(link, body, failed, "Copy of an expired shared owner");
        const another = method0(link.tree, pointer, "copy");
        add(link, body, new Assign(field, another));
    } else {
        const pointer = input(link, inputs, "claimed", conventionOwn, arc);
        const moved = take(link.tree, pointer);
        add(link, body, new Assign(field, moved));
    }
    const action = routine(link, inputs, body, null, false);
    return new Method("__init__", conventionMake, null, action);
}

function leaving(link: mut<Link>, arc: Id<Type>): Method {
    const self = link.tree.expressions.add(receiver);
    const pointer = member(link.tree, self, "cell");
    const moved = take(link.tree, pointer);
    let body = new IdList<Statement>();
    add(link, body, new Return(moved));
    const action = routine(link, new IdList<Parameter>(), body, arc, false);
    return new Method("leave", conventionEnd, null, action);
}

// §36.3. Consume the claim outside the origin parameters of SharedOwner.
// The item here and the generated release step have the same closed type.
function ending(link: mut<Link>, payload: TypeId): void {
    let inputs = new IdList<Parameter>();
    const arc = cellPointer(link, payload);
    const pointer = input(link, inputs, "cell", conventionOwn, arc);
    const loop = link.layout.releaseLooped(payload) ? loopParameter(link, inputs) : null;
    const count = claims(link, pointer);
    const one = integer(link.tree, 1);
    const left = method1(link.tree, count, "fetch_sub", one);
    const last = binary(link.tree, operatorEqual, left, one);
    let end = new IdList<Statement>();
    const storage = load(link.tree, pointer, null);
    const field = member(link.tree, storage, "item");
    const item = method0(link.tree, field, "take");
    const action = released(link, payload, item, loop);
    call(link, end, action);
    let body = new IdList<Statement>();
    when(link, body, last, end);
    const fails = link.layout.releasing.throws(payload);
    const result = routine(link, inputs, body, null, fails);
    const name = link.common(releaseCellName(payload));
    link.item(new FunctionItem(name, result));
}

function owner(link: mut<Link>, payload: TypeId): void {
    link.inside = true;
    const arc = cellPointer(link, payload);
    link.inside = false;
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("cell", arc)));
    let methods = new IdList<Method>();
    const first = initializing(link, arc, false);
    const another = initializing(link, arc, true);
    methods.append(link.tree.methods.add(first));
    methods.append(link.tree.methods.add(another));
    // A weak-only layout has no strong end and no selected payload release.
    if (link.layout.demand.release(payload)) {
        const end = leaving(link, arc);
        methods.append(link.tree.methods.add(end));
    }
    const name = link.common(concat("SharedOwner_", decimal(payload.position)));
    const layout = new StructForm(link.layout.reads(payload), link.layout.changes(payload), copyWritten, new StructEnd(null, null), null);
    const rows = link.tree.fields.run(fields);
    const calls = link.tree.methods.run(methods);
    link.item(new StructItem(name, layout, rows, calls, null));
}

function upgrade(link: mut<Link>, payload: TypeId): void {
    const pointer = cellPointer(link, payload);
    const strong = cellOwner(link, payload);
    const out = typeOf1(link, intrinsicOptional, strong);
    let inputs = new IdList<Parameter>();
    const weak = input(link, inputs, "weak", conventionRead, pointer);
    const ok = acquire(link, weak);
    const copied = method0(link.tree, weak, "copy");
    const constructor = typeValue(link.tree, strong);
    const holder = invoke1(link.tree, constructor, copied);
    let yes = new IdList<Statement>();
    add(link, yes, new Return(holder));
    let body = new IdList<Statement>();
    when(link, body, ok, yes);
    const none = link.tree.expressions.add(absent);
    add(link, body, new Return(none));
    const action = routine(link, inputs, body, out, false);
    const name = link.common(upgradeName(payload));
    link.item(new FunctionItem(name, action));
}

// §22.4. Destruction of a ready slot ends its own claim. A rolled-back
// initialization and the marker it replaces both have an empty item.
function slotOwner(link: mut<Link>, shared: TypeId, payload: TypeId): void {
    link.inside = true;
    const owner = valueType(link, shared);
    link.inside = false;
    const item = typeOf1(link, intrinsicOptional, owner);
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("item", item)));
    const self = link.tree.expressions.add(receiver);
    const field = member(link.tree, self, "item");
    let body = new IdList<Statement>();
    if (link.layout.nativeShared(link.program, payload) || (!link.layout.releasing.throws(shared) && !link.layout.releaseLooped(shared))) {
        let live = new IdList<Statement>();
        const claimed = method0(link.tree, field, "take");
        const end = released(link, shared, claimed, null);
        call(link, live, end);
        when(link, body, field, live);
    }
    const moved = take(link.tree, field);
    const empty = method0(link.tree, moved, "deinit_assert_empty");
    call(link, body, empty);
    const drop = routine(link, new IdList<Parameter>(), body, null, false);
    let methods = new IdList<Method>();
    methods.append(link.tree.methods.add(new Method("__deinit__", conventionEnd, null, drop)));
    const name = slotBinding(link, payload);
    const layout = new StructForm(link.layout.reads(payload), link.layout.changes(payload), copyNever, null, null);
    const rows = link.tree.fields.run(fields);
    const calls = link.tree.methods.run(methods);
    link.item(new StructItem(name, layout, rows, calls, null));
}

export function writeCells(link: mut<Link>): void {
    let written = zeros(link.program.types.count());
    let started = false;
    for (let i: uint32 = 0; i < written.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!link.names.structs.uses(type) || link.program.types.open(type)) continue;
        const kind = link.program.types.kind(type);
        if (!kind.same(kindShared) && !kind.same(kindWeak)) continue;
        const payload = link.program.types.argument(type, 0);
        if (!link.layout.sharedCell(link.program, payload) || written.at(payload.position) !== 0) continue;
        written.replace(payload.position, 1);
        if (!started) acquisition(link);
        started = true;
        cell(link, payload);
        owner(link, payload);
        if (link.layout.demand.release(payload)) ending(link, payload);
        upgrade(link, payload);
    }
    const executor = link.names.functions.slots.count();
    const seen = zeros(link.program.types.count());
    for (let i: uint32 = 0; i < executor + link.names.functions.threadSlots.count(); i += 1) {
        const shared = i < executor ? link.names.functions.slots.at(i) : link.names.functions.threadSlots.at(i - executor);
        if (seen.at(shared.position) !== 0) continue;
        seen.replace(shared.position, 1);
        const payload = link.program.types.argument(shared, 0);
        if (storedClaim(link, payload)) slotOwner(link, shared, payload);
    }
}

export function initialCell(link: mut<Link>, payload: TypeId, value: ExpressionId): ExpressionId {
    const form = counter(link);
    const atomic = typeValue(link.tree, form);
    const one = integer(link.tree, 1);
    const count = invoke1(link.tree, atomic, one);
    const cellForm = cellType(link, payload);
    const constructor = typeValue(link.tree, cellForm);
    const data = invoke2(link.tree, constructor, count, value);
    const pointer = cellPointer(link, payload);
    const arc = typeValue(link.tree, pointer);
    return invoke1(link.tree, arc, data);
}
