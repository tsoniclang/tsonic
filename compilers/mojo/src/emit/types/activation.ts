import { positionType } from "../values/position.js";
import { beginName, ownerForm } from "../adapters/mixed.js";
import { waitType } from "../adapters/subscription.js";
import { Graph } from "@base/order/graph";
import { writeDriver } from "./driver.js";
import { ClosureBuild } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { childOf } from "../frame/placement.js";
import { type FrameName, FrameOrigins } from "../../selection/frames.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Body } from "@core/bodies/body";
import { taskForm } from "@core/bodies/function";
import { Advance, Await } from "@core/operations/control";
import type { ClosureKey } from "@core/storage/key";
import type { Slot, SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import {
    runtimeAddressof,
    runtimeHead,
    runtimeStoredcell,
    runtimeUnopened,
    runtimeAddress,
    runtimeBase,
    runtimeBeginsequence,
    runtimeFailure,
    runtimeMakeframe,
    runtimePlaceas,
    runtimePlaceat,
    runtimeRunframe,
    runtimeStep,
    runtimeStepped,
    runtimeSuspended,
    runtimeValueas,
} from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { absent } from "../../tree/literal.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { copyNever, FunctionItem, Method, StructEnd, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement, Variable } from "../../tree/statement.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { Parameter, conventionChange, conventionEnd, conventionRead, Outcome, Type } from "../../tree/type.js";
import { applied, applied2, runtimeCall, runtimeCall3 } from "../adapters/apply.js";
import { ending } from "../releases/ending.js";
import { captureCount, capturedInput, environmentType, environmentPointer, settleCaptures } from "./environment.js";
import {
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    invoke2,
    load,
    member,
    method0,
    method1,
    named,
    reference,
    take,
    typeValue,
} from "../frame/expression.js";
import type { FrameFields } from "../slots/field.js";
import { Frame, heldAs, heldValue, holding, inputHeld } from "../frame/frame.js";
import { Incoming, inputName, inputSlot } from "../slots/incoming.js";
import type { Link } from "../frame/link.js";
import { movedOut } from "../slots/moved.js";
import { type Plan, planBody } from "../slots/plan.js";
import { inputField, traversal } from "./traversal.js";
import { sourceRoutine, writeStatements } from "../routine.js";
import { Source } from "../frame/source.js";
import { innerType } from "../control/suspend.js";
import {
    changesLoans,
    contentType,
    frameType,
    inputsType,
    pointerTo,
    loopParameter,
    readsLoans,
    storeType,
    typeOf1,
    usesOrigin,
    valueType,
} from "./typing.js";

function arrowOf(link: Link, body: uint32): Id<ClosureKey> | null {
    const first = link.layout.bodies.instances;
    return body < first ? null : new Id<ClosureKey>(body - first);
}

// Ask the same native type constructors as the fields. Type arguments of
// nominal types count, even where the source operation was a scalar read.
function includeType(origins: mut<FrameOrigins>, index: uint32, link: Link, type: Id<Type>): void {
    if (usesOrigin(link, type, false)) {
        origins.reads.replace(index, 1);
    }
    if (usesOrigin(link, type, true)) {
        origins.changes.replace(index, 1);
    }
}

function storedOrigins(
    link: mut<Link>,
    source: Source,
    plan: Plan,
    origins: mut<FrameOrigins>,
    parents: mut<Graph>,
): void {
    const step = origins.index(source.body, false);
    const inputs = origins.index(source.body, true);
    const inner = valueType(link, innerType(source));
    includeType(origins, step, link, inner);
    const arrow = arrowOf(link, source.body);
    if (arrow !== null && captureCount(source.program, arrow) !== 0) {
        const pointer = environmentPointer(link, arrow);
        includeType(origins, step, link, pointer);
        includeType(origins, inputs, link, pointer);
    }
    for (let i: uint32 = 0; i < source.code.body.inputs.count; i += 1) {
        const row = source.slot(inputSlot(source, i));
        const type = contentType(link, row.type, row.content);
        includeType(origins, inputs, link, type);
    }
    for (let i: uint32 = 0; i < source.code.body.slotCount(); i += 1) {
        const slot = new Id<Slot>(i);
        if (!plan.homes.field(slot)) {
            continue;
        }
        if (link.names.elements.positions.landing(source.body, slot) !== null) {
            continue;
        }
        const row = source.slot(slot);
        const type = contentType(link, row.type, row.content);
        includeType(origins, step, link, type);
    }
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        const op = source.code.body.row(id).operation;
        if (is<ClosureBuild>(op) && op.captures.count !== 0 && !source.layout.environments.block(op.body)) {
            const type = environmentType(link, op.body);
            includeType(origins, step, link, type);
        }
        if (!is<Call>(op)) {
            continue;
        }
        const child = childOf(link, source, id, op);
        if (child === null) {
            continue;
        }
        parents.connect(origins.index(child.body, child.pending), step);
        if (child.request) {
            parents.connect(origins.index(child.body, false), step);
        }
    }
}

// Type requests here are private to planning. They neither cause imports
// nor force the emission of descriptors in a module of the output.
export function frameOrigins(link: mut<Link>, program: Program, layout: Layout): FrameOrigins {
    const count = layout.bodies.count;
    let origins = new FrameOrigins(count);
    let parents = new Graph(count * 2);
    for (let body: uint32 = 0; body < count; body += 1) {
        if (!link.names.frames.has(body)) {
            continue;
        }
        const code: borrow<Verified> = layout.bodies.code(program, body);
        let source = new Source(program, layout, code, body);
        const plan = planBody(source, link);
        storedOrigins(link, source, plan, origins, parents);
    }
    parents.spread(origins.reads);
    parents.spread(origins.changes);
    return move(origins);
}

// The fields for the slots that live across a point, and for the inputs.
function slotFields(frame: mut<Frame>, source: Source, plan: Plan): void {
    for (let position: uint32 = 0; position < source.code.body.slotCount(); position += 1) {
        const slot = new Id<Slot>(position);
        if (!plan.homes.field(slot)) {
            continue;
        }
        const row = source.slot(slot);
        const landing = frame.link.names.elements.positions.landing(source.body, slot);
        if (landing !== null) {
            const width = positionType(frame.link, landing.paths);
            const optional = typeOf1(frame.link, intrinsicOptional, width);
            const none = frame.link.tree.expressions.add(absent);
            const saved = frame.field(inputName(source.wanted(slot)) ?? "position", optional, none);
            if (saved === null) {
                throw new Error("A position needs its waiting frame");
            }
            frame.bindPosition(slot, saved);
            frame.fields.stores(slot);
            continue;
        }
        frame.link.inside = true;
        const kept = contentType(frame.link, row.type, row.content);
        const inside = storeType(frame.link, kept, plan.homes.keeps(slot));
        frame.link.inside = false;
        const given = contentType(frame.link, row.type, row.content);
        const outside = storeType(frame.link, given, plan.homes.keeps(slot));
        const callee = typeValue(frame.link.tree, outside);
        const empty = invoke0(frame.link.tree, callee);
        const field = frame.field(inputName(source.wanted(slot)) ?? "part", inside, empty);
        if (field === null) {
            throw new Error("A body that waits without a frame");
        }
        const held = heldAs(frame.link, row.type, row.content);
        frame.bindSpace(slot, field, held, plan.homes.keeps(slot));
        frame.fields.stores(slot);
    }
}

// The frame stays in place. Both the step and the release routines see wildcard origins.
function framePlace(link: mut<Link>, body: uint32): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    const form = frameType(link, body);
    return link.tree.types.at(form).inputs.count === 0 ? self : applied(link, runtimePlaceas, form, self);
}

// def step(mut self, mut loop: Loop) raises Failure -> Step: return load_step(self, loop)
function stepping(link: mut<Link>, body: uint32, inlined: boolean): Method {
    let inputs = new IdList<Parameter>();
    const loop = link.layout.looped(body) ? loopParameter(link, inputs) : null;
    const whole = framePlace(link, body);
    const binding = link.step(body);
    const callee = reference(link.tree, binding);
    const call = loop === null ? invoke1(link.tree, callee, whole) : invoke2(link.tree, callee, whole, loop);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(new Return(call)));
    const step = link.runtimeType(runtimeStep);
    const error = link.runtimeType(runtimeFailure);
    const parameters = link.tree.parameters.run(inputs);
    return new Method(
        "step",
        conventionChange,
        null,
        new Routine(parameters, new Outcome(step, error), link.tree.block(statements), inlined, null),
    );
}

// def drop(mut self, mut loop: Loop) raises Failure: the unread answer of an ended task. A producer closes its item at IfReady.
function dropping(link: mut<Link>, body: uint32, type: TypeId): Method {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const self = framePlace(link, body);
    const base = member(link.tree, self, "base");
    const kept = member(link.tree, base, "value");
    const value = method0(link.tree, kept, "take");
    const statement = ending(link, type, value, loop);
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

// A leaf producer can suspend at Start and Yield without stepping another frame.
// Inline its step so that Mojo need not pass the whole frame out and back per item.
function innermost(source: Source): boolean {
    const form = source.layout.bodies.form(source.program, source.body);
    if (!form.yields) {
        return false;
    }
    const rows: borrow<Body> = source.code.body;
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        const operation = rows.row(id).operation;
        if (is<Advance>(operation) || is<Await>(operation)) {
            return false;
        }
    }
    return true;
}

function writeFrame(link: mut<Link>, source: Source, fields: FrameFields, inner: TypeId): void {
    let rows = new IdList<StructField>();
    link.inside = true;
    const value = valueType(link, inner);
    link.inside = false;
    const base = link.runtime(runtimeBase);
    const first = typeOf1(link, base, value);
    rows.append(link.tree.fields.add(new StructField("base", first)));
    if (link.names.functions.mixed && source.form.same(taskForm)) {
        const waiting = waitType(link);
        rows.append(link.tree.fields.add(new StructField("awaited", waiting)));
    }
    for (let position: uint32 = 0; position < fields.count(); position += 1) {
        const field = fields.row(position);
        rows.append(link.tree.fields.add(new StructField(field.name, field.type)));
    }
    let methods = new IdList<Method>();
    const step = stepping(link, source.body, innermost(source));
    methods.append(link.tree.methods.add(step));
    if (source.form.same(taskForm) && link.layout.releasing.has(inner)) {
        const drop = dropping(link, source.body, inner);
        methods.append(link.tree.methods.add(drop));
    }
    const trait = link.runtime(source.looped ? runtimeSuspended : runtimeStepped);
    const form = new StructForm(
        link.names.frames.origins.reading(source.body, false),
        link.names.frames.origins.changing(source.body, false),
        copyNever,
        null,
        trait,
    );
    const binding = link.frame(source.body);
    const all = link.tree.fields.run(rows);
    const steps = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, steps, null));
}

// load_frame(base=Base[String](), name=Keep[String]())
function emptyFrame(
    link: mut<Link>,
    fields: FrameFields,
    form: Id<Type>,
    inner: TypeId,
    saved: ExpressionId | null,
    mixed: boolean,
): ExpressionId {
    const value = valueType(link, inner);
    const binding = link.runtime(runtimeBase);
    const type = typeOf1(link, binding, value);
    const base = typeValue(link.tree, type);
    let inputs = new IdList<Expression>();
    const empty = invoke0(link.tree, base);
    inputs.append(named(link.tree, "base", empty));
    if (mixed) {
        const task = waitType(link);
        const constructor = typeValue(link.tree, task);
        const waiting = invoke0(link.tree, constructor);
        inputs.append(named(link.tree, "awaited", waiting));
    }
    for (let position: uint32 = 0; position < fields.count(); position += 1) {
        const field = fields.row(position);
        const value = position === 0 && saved !== null ? saved : field.value;
        inputs.append(named(link.tree, field.name, value));
    }
    const formRow = typeValue(link.tree, form);
    return invoke(link.tree, formRow, inputs);
}

// Only arguments and the environment enter the unopened record. A loan
// that arrives by reference must be retained by its native address.
function argument(link: mut<Link>, source: Source, incoming: Incoming, position: uint32): ExpressionId {
    const slot = source.slot(inputSlot(source, position));
    const input = reference(link.tree, incoming.bindings.at(position));
    if (slot.content.owned()) {
        return movedOut(link, slot.type, input);
    }
    const held = heldAs(link, slot.type, slot.content);
    const loan = inputHeld(link, slot.type, slot.content);
    return loan.same(heldValue) ? holding(link, input, held) : input;
}

function optionalCell(link: mut<Link>, incoming: mut<Incoming>, name: string, type: Id<Type>): ExpressionId {
    const optional = typeOf1(link, intrinsicOptional, type);
    const home = link.tree.bindings.add(new Binding(name));
    let parameter = new Parameter(conventionRead, home, optional);
    parameter.defaultNone = true;
    incoming.parameters.append(link.tree.parameters.add(parameter));
    return reference(link.tree, home);
}

function handle(link: mut<Link>, result: TypeId, at: ExpressionId): Return {
    const type = valueType(link, result);
    const callee = typeValue(link.tree, type);
    const value = invoke1(link.tree, callee, at);
    return new Return(value);
}

function captured(link: Link, source: Source): boolean {
    const arrow = arrowOf(link, source.body);
    return arrow !== null && captureCount(source.program, arrow) !== 0;
}

// At Start the inputs are still the only live values. Both the first
// request and Start.closed enter the same frame with those inputs.
function start(link: mut<Link>, source: Source, fields: FrameFields, incoming: mut<Incoming>): Method {
    let parameters = new IdList<Parameter>();
    const loop = loopParameter(link, parameters);
    const body = beginFrame(link, source, fields, incoming, loop);
    const address = link.runtimeType(runtimeAddress);
    const routine = new Routine(
        link.tree.parameters.run(parameters),
        new Outcome(address, null),
        link.tree.block(body),
        true,
        null,
    );
    return new Method("start", conventionEnd, null, routine);
}

function unopened(link: mut<Link>, source: Source, fields: FrameFields, incoming: mut<Incoming>): IdList<Statement> {
    const body = source.body;
    const index = link.names.frames.number(body, link.gpu.host) - 1;
    const form = inputsType(link, index);
    let rows = new IdList<StructField>();
    let args = new IdList<Expression>();
    const header = link.runtimeType(runtimeHead);
    rows.append(link.tree.fields.add(new StructField("header", header)));
    const head = typeValue(link.tree, header);
    args.append(invoke0(link.tree, head));
    const address = link.runtimeType(runtimeAddress);
    const home = typeOf1(link, intrinsicOptional, address);
    rows.append(link.tree.fields.add(new StructField("home", home)));
    args.append(optionalCell(link, incoming, "home", address));
    if (captured(link, source)) {
        const saved = fields.row(0);
        rows.append(link.tree.fields.add(new StructField("captured", saved.type)));
        args.append(saved.value);
    }
    let end: StructEnd | null = null;
    for (let i: uint32 = 0; i < incoming.bindings.count(); i += 1) {
        const slot = source.slot(inputSlot(source, i));
        if (slot.content.owned() && link.layout.releasing.requiresPlan(slot.type)) {
            end = new StructEnd(null, null);
        }
        link.inside = true;
        const type = contentType(link, slot.type, slot.content);
        link.inside = false;
        rows.append(link.tree.fields.add(new StructField(inputField(i), type)));
        args.append(argument(link, source, incoming, i));
    }
    let methods = new IdList<Method>();
    const open = start(link, source, fields, incoming);
    methods.append(link.tree.methods.add(open));
    const trait = link.runtime(runtimeUnopened);
    const shape = new StructForm(
        link.names.frames.origins.reading(body, true),
        link.names.frames.origins.changing(body, true),
        copyNever,
        end,
        trait,
    );
    const name = link.inputsAt(index);
    const stored = link.tree.fields.run(rows);
    const entries = link.tree.methods.run(methods);
    link.item(new StructItem(name, shape, stored, entries, null));
    const callee = typeValue(link.tree, form);
    const empty = invoke(link.tree, callee, args);
    const number = integer(link.tree, index + 1);
    const pointer = pointerTo(link, form, true);
    const cell = optionalCell(link, incoming, "pending", pointer);
    const at = runtimeCall3(link, runtimeMakeframe, empty, number, cell);
    const type = link.names.frames.row(index).result;
    const result = handle(link, type, at);
    let statements = new IdList<Statement>();
    statements.append(link.tree.addStatement(result));
    return move(statements);
}

function beginMixed(
    link: mut<Link>,
    source: Source,
    fields: FrameFields,
    incoming: Incoming,
    empty: ExpressionId,
): IdList<Statement> {
    let body = new IdList<Statement>();
    const loop = incoming.loop;
    if (loop === null) {
        throw new Error("A mixed coroutine needs its owner loop");
    }
    const form = frameType(link, source.body);
    const type = ownerForm(link, form);
    const constructor = typeValue(link.tree, type);
    const created = invoke1(link.tree, constructor, empty);
    const binding = link.tree.bindings.add(new Binding("frame"));
    body.append(link.tree.addStatement(new Variable(binding, type, created)));
    const owner = reference(link.tree, binding);
    const frame = load(link.tree, owner, null);
    for (let i: uint32 = 0; i < incoming.bindings.count(); i += 1) {
        const id = inputSlot(source, i);
        const value = argument(link, source, incoming, i);
        const field = member(link.tree, frame, fields.slot(id));
        const fill = method1(link.tree, field, "fill", value);
        body.append(link.tree.addStatement(new Evaluate(fill, true)));
    }
    const index = link.names.frames.number(source.body, link.gpu.host) - 1;
    const name = link.common(beginName(index));
    const begin = reference(link.tree, name);
    const moved = take(link.tree, owner);
    const result = invoke2(link.tree, begin, loop, moved);
    body.append(link.tree.addStatement(new Return(result)));
    return move(body);
}

// Construct the request frame at the checked call, or from a record taken
// on the first request. A saved cell can only be used by its own producer.
function beginFrame(
    link: mut<Link>,
    source: Source,
    fields: FrameFields,
    incoming: mut<Incoming>,
    opened: ExpressionId | null,
): IdList<Statement> {
    const row: FrameName = link.names.frames.at(source.body);
    const inner = innerType(source);
    let statements = new IdList<Statement>();
    const form = frameType(link, source.body);
    const self = link.tree.expressions.add(receiver);
    const capture = opened !== null && captured(link, source) ? member(link.tree, self, "captured") : null;
    const mixed = link.names.functions.mixed && source.form.same(taskForm);
    const empty = emptyFrame(link, fields, form, inner, capture, mixed);
    if (mixed) {
        return beginMixed(link, source, fields, incoming, empty);
    }
    const number = integer(link.tree, link.names.frames.number(source.body, link.gpu.host));
    let cell: ExpressionId;
    if (opened === null) {
        const pointer = pointerTo(link, form, true);
        cell = optionalCell(link, incoming, "home", pointer);
    } else {
        const supplied = member(link.tree, self, "home");
        cell = applied(link, runtimeStoredcell, form, supplied);
    }
    const made = runtimeCall3(link, runtimeMakeframe, empty, number, cell);
    const at = link.tree.bindings.add(new Binding("at"));
    const address = link.runtimeType(runtimeAddress);
    statements.append(link.tree.addStatement(new Variable(at, address, made)));
    for (let position: uint32 = 0; position < incoming.bindings.count(); position += 1) {
        const id: SlotId = inputSlot(source, position);
        const slot = source.slot(id);
        let value: ExpressionId;
        if (opened === null) {
            value = argument(link, source, incoming, position);
        } else {
            const input = member(link.tree, self, inputField(position));
            value = slot.content.owned() ? movedOut(link, slot.type, input) : input;
            // start consumes Self, but the request frame uses the fixed entry origins.
            if (!slot.content.owned() || readsLoans(link, slot.type) || changesLoans(link, slot.type)) {
                const formOfInput = contentType(link, slot.type, slot.content);
                value = applied(link, runtimeValueas, formOfInput, value);
            }
        }
        const name = reference(link.tree, at);
        const place = applied(link, runtimePlaceat, form, name);
        const field = member(link.tree, place, fields.slot(id));
        const filled = method1(link.tree, field, "fill", value);
        statements.append(link.tree.addStatement(new Evaluate(filled, true)));
    }
    const pointer = reference(link.tree, at);
    const loop = source.looped ? (opened ?? incoming.loop) : null;
    const run =
        loop === null
            ? applied(link, runtimeBeginsequence, form, pointer)
            : applied2(link, runtimeRunframe, form, pointer, loop);
    statements.append(link.tree.addStatement(new Evaluate(run, true)));
    const nameRow = reference(link.tree, at);
    const result = opened === null ? handle(link, row.result, nameRow) : new Return(nameRow);
    statements.append(link.tree.addStatement(result));
    return move(statements);
}

// A nested visitor can capture this address for the step, but cannot capture a frame with wildcard origins.
function stepPlace(frame: mut<Frame>, source: Source, self: Id<Binding>, form: Id<Type>): ExpressionId {
    const place = reference(frame.link.tree, self);
    if (!source.visits || frame.link.tree.types.at(form).inputs.count === 0) {
        return place;
    }
    const address = runtimeCall(frame.link, runtimeAddressof, place);
    const type = frame.link.runtimeType(runtimeAddress);
    const at = frame.keep(address, type);
    return applied(frame.link, runtimePlaceat, form, at);
}

// The function of the source for a body that waits or that gives a sequence. It adds the struct of the frame and the function with
// the code.
export function activation(link: mut<Link>, program: Program, layout: Layout, body: uint32): Routine {
    if (link.names.frames.at(body).run !== null) {
        const arrow = arrowOf(link, body);
        traversal(link, program, layout, body, arrow);
    }
    const code: borrow<Verified> = layout.bodies.code(program, body);
    let source = new Source(program, layout, code, body);
    const plan = planBody(source, link);
    const inner = innerType(source);
    let frame = new Frame(link, code.body.slotCount());
    const self = frame.link.tree.bindings.add(new Binding("frame"));
    const form = frameType(frame.link, body);
    const place = stepPlace(frame, source, self, form);
    frame.fields.frame = place;
    let extra = new IdList<Parameter>();
    const arrow = arrowOf(frame.link, body);
    if (arrow !== null && captureCount(program, arrow) !== 0) {
        const given = capturedInput(frame.link, arrow, extra);
        frame.link.inside = true;
        const type = environmentPointer(frame.link, arrow);
        frame.link.inside = false;
        const pointer = frame.field("captured", type, given);
        if (pointer !== null) {
            settleCaptures(frame, source, arrow, pointer);
        }
    }
    let incoming = new Incoming(frame.link, source, extra);
    slotFields(frame, source, plan);
    let inputs = new IdList<Parameter>();
    inputs.append(frame.link.tree.parameters.add(new Parameter(conventionChange, self, form)));
    frame.loop = source.looped ? loopParameter(frame.link, inputs) : null;
    writeStatements(frame, source, plan);
    const block = frame.finish();
    const pending = frame.link.names.frames.at(body).inputs !== null;
    const statements = pending
        ? unopened(frame.link, source, frame.fields, incoming)
        : beginFrame(frame.link, source, frame.fields, incoming, null);
    writeFrame(frame.link, source, frame.fields, inner);
    const driver = frame.link.names.driver;
    if (driver !== null && body === driver.main.position) {
        const mixed = frame.link.names.functions.mixed;
        const fresh = emptyFrame(frame.link, frame.fields, form, inner, null, mixed);
        writeDriver(frame.link, driver, form, fresh);
    }
    const step = frame.link.runtimeType(runtimeStep);
    const error = frame.link.runtimeType(runtimeFailure);
    const routine = new Routine(
        frame.link.tree.parameters.run(inputs),
        new Outcome(step, error),
        block,
        innermost(source),
        null,
    );
    const binding = frame.link.step(body);
    frame.link.item(new FunctionItem(binding, routine));
    const parameters = frame.link.tree.parameters.run(incoming.parameters);
    const given = frame.link.names.frames.at(body).result;
    const result = valueType(frame.link, given);
    const start = frame.link.tree.block(statements);
    return sourceRoutine(frame.link, body, parameters, new Outcome(result, null), start);
}
