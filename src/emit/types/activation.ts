import type { FrameName } from "../../selection/frames.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Body } from "@core/bodies/body";
import { taskForm } from "@core/bodies/function";
import { Advance } from "@core/operations/control";
import type { ClosureKey } from "@core/storage/key";
import type { Slot, SlotId } from "@core/storage/slot";
import type { Verified } from "@core/bodies/verified";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { runtimeAddress, runtimeBase, runtimeBeginsequence, runtimeFailure, runtimeMakeframe, runtimePlaceas, runtimePlaceat, runtimeRunframe,
    runtimeStep, runtimeStepped, runtimeSuspended } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { copyNever, FunctionItem, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement, Variable } from "../../tree/statement.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { Parameter, conventionChange, conventionRead, Outcome, Type } from "../../tree/type.js";
import { applied, applied2, runtimeCall3 } from "../adapters/apply.js";
import { ending } from "../releases/ending.js";
import { captureCount, capturedInput, environmentPointer, settleCaptures } from "./environment.js";
import { type ExpressionId, integer, invoke, invoke0, invoke1, invoke2, member, method0, method1, named, reference,
    typeValue } from "../frame/expression.js";
import type { FrameFields } from "../slots/field.js";
import { Frame, heldAs, heldValue, holding, inputHeld } from "../frame/frame.js";
import { Incoming, inputName, inputSlot } from "../slots/incoming.js";
import type { Link } from "../frame/link.js";
import { movedOut } from "../slots/moved.js";
import { Plan } from "../slots/plan.js";
import { traversal } from "./traversal.js";
import { sourceRoutine, writeStatements } from "../routine.js";
import { Source } from "../frame/source.js";
import { innerType } from "../control/suspend.js";
import { contentType, frameType, pointerTo, loopParameter, storeType, typeOf1, valueType } from "./typing.js";

function arrowOf(link: Link, body: uint32): Id<ClosureKey> | null {
    const first = link.layout.bodies.instances;
    return body < first ? null : new Id<ClosureKey>(body - first);
}

// The fields for the slots that live across a point, and for the inputs.
function slotFields(frame: mut<Frame>, source: Source, plan: Plan): void {
    for (let position: uint32 = 0; position < source.code.body.slotCount(); position += 1) {
        const slot = new Id<Slot>(position);
        if (!plan.homes.field(slot)) continue;
        const row = source.slot(slot);
        frame.link.inside = true;
        const kept = contentType(frame.link, row.type, row.content);
        const inside = storeType(frame.link, kept, plan.homes.keeps(slot));
        frame.link.inside = false;
        const given = contentType(frame.link, row.type, row.content);
        const outside = storeType(frame.link, given, plan.homes.keeps(slot));
        const callee = typeValue(frame.link.tree, outside);
        const empty = invoke0(frame.link.tree, callee);
        const field = frame.field(inputName(source.wanted(slot)) ?? "part", inside, empty);
        if (field === null) throw new Error("A body that waits without a frame");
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
    return new Method("step", conventionChange, null, new Routine(parameters, new Outcome(step, error), link.tree.block(statements), inlined, null));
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
    const test = member(link.tree, again, "there");
    let statements = new IdList<Statement>();
    const taken = link.tree.block(inside);
    statements.append(link.tree.addStatement(new If(test, taken, null)));
    const error = link.runtimeType(runtimeFailure);
    const parameters = link.tree.parameters.run(inputs);
    return new Method("drop", conventionChange, null, new Routine(parameters, new Outcome(null, error), link.tree.block(statements), false, null));
}

// Whether a generator asks no other sequence for its items. Its step is written in place of each request, so that Mojo keeps what
// it stores in registers. A generator that asks another one could come back to itself.
function innermost(source: Source): boolean {
    const form = source.layout.bodies.form(source.program, source.body);
    if (form.waits || !form.yields) return false;
    const rows: borrow<Body> = source.code.body;
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        if (is<Advance>(rows.row(id).operation)) return false;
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
    const form = new StructForm(link.layout.frameReads(source.body), link.layout.frameChanges(source.body), copyNever, null, trait);
    const binding = link.frame(source.body);
    const all = link.tree.fields.run(rows);
    const steps = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, steps, null));
}

// load_frame(base=Base[String](), name=Keep[String]())
function emptyFrame(link: mut<Link>, fields: FrameFields, form: Id<Type>, inner: TypeId): ExpressionId {
    const value = valueType(link, inner);
    const binding = link.runtime(runtimeBase);
    const type = typeOf1(link, binding, value);
    const base = typeValue(link.tree, type);
    let inputs = new IdList<Expression>();
    const empty = invoke0(link.tree, base);
    inputs.append(named(link.tree, "base", empty));
    for (let position: uint32 = 0; position < fields.count(); position += 1) {
        const field = fields.row(position);
        inputs.append(named(link.tree, field.name, field.value));
    }
    const formRow = typeValue(link.tree, form);
    return invoke(link.tree, formRow, inputs);
}

// The frame gets its inputs in its block and runs up to its first wait. The result is the task or the sequence.
function beginning(link: mut<Link>, source: Source, fields: FrameFields, incoming: mut<Incoming>): IdList<Statement> {
    const row: FrameName = link.names.frames.at(source.body);
    const inner = innerType(source);
    let statements = new IdList<Statement>();
    const form = frameType(link, source.body);
    const empty = emptyFrame(link, fields, form, inner);
    const number = integer(link.tree, link.names.frames.number(source.body, link.gpu.host));
    const pointerType = pointerTo(link, form, true);
    const optional = typeOf1(link, intrinsicOptional, pointerType);
    const home = link.tree.bindings.add(new Binding("home"));
    let parameter = new Parameter(conventionRead, home, optional);
    parameter.defaultNone = true;
    incoming.parameters.append(link.tree.parameters.add(parameter));
    const cell = reference(link.tree, home);
    const made = runtimeCall3(link, runtimeMakeframe, empty, number, cell);
    const at = link.tree.bindings.add(new Binding("at"));
    const address = link.runtimeType(runtimeAddress);
    statements.append(link.tree.addStatement(new Variable(at, address, made)));
    for (let position: uint32 = 0; position < incoming.bindings.count(); position += 1) {
        const id: SlotId = inputSlot(source, position);
        const slot = source.slot(id);
        const input = reference(link.tree, incoming.bindings.at(position));
        const held = heldAs(link, slot.type, slot.content);
        const loan = inputHeld(link, slot.type, slot.content);
        const value = slot.content.owned() ? movedOut(link, slot.type, input) : loan.same(heldValue) ? holding(link, input, held) : input;
        const name = reference(link.tree, at);
        const place = applied(link, runtimePlaceat, form, name);
        const field = member(link.tree, place, fields.slot(id));
        const filled = method1(link.tree, field, "fill", value);
        statements.append(link.tree.addStatement(new Evaluate(filled, true)));
    }
    const pointer = reference(link.tree, at);
    const loop = incoming.loop;
    const run = loop === null ? applied(link, runtimeBeginsequence, form, pointer) : applied2(link, runtimeRunframe, form, pointer, loop);
    statements.append(link.tree.addStatement(new Evaluate(run, true)));
    const inside = valueType(link, row.result);
    const formRow = typeValue(link.tree, inside);
    const nameRow = reference(link.tree, at);
    const result = invoke1(link.tree, formRow, nameRow);
    statements.append(link.tree.addStatement(new Return(result)));
    return move(statements);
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
    const plan = new Plan(source);
    const inner = innerType(source);
    let frame = new Frame(link, code.body.slotCount());
    const self = frame.link.tree.bindings.add(new Binding("frame"));
    frame.fields.frame = self;
    let extra = new IdList<Parameter>();
    const arrow = arrowOf(frame.link, body);
    if (arrow !== null && captureCount(program, arrow) !== 0) {
        const given = capturedInput(frame.link, arrow, extra);
        frame.link.inside = true;
        const type = environmentPointer(frame.link, arrow);
        frame.link.inside = false;
        const pointer = frame.field("captured", type, given);
        if (pointer !== null) settleCaptures(frame, source, arrow, pointer);
    }
    let incoming = new Incoming(frame.link, source, extra);
    slotFields(frame, source, plan);
    let inputs = new IdList<Parameter>();
    const form = frameType(frame.link, body);
    inputs.append(frame.link.tree.parameters.add(new Parameter(conventionChange, self, form)));
    frame.loop = source.looped ? loopParameter(frame.link, inputs) : null;
    writeStatements(frame, source, plan);
    const block = frame.finish();
    const statements = beginning(frame.link, source, frame.fields, incoming);
    writeFrame(frame.link, source, frame.fields, inner);
    const step = frame.link.runtimeType(runtimeStep);
    const error = frame.link.runtimeType(runtimeFailure);
    const routine = new Routine(frame.link.tree.parameters.run(inputs), new Outcome(step, error), block, innermost(source), null);
    const binding = frame.link.step(body);
    frame.link.item(new FunctionItem(binding, routine));
    const parameters = frame.link.tree.parameters.run(incoming.parameters);
    const given = frame.link.names.frames.at(body).result;
    const result = valueType(frame.link, given);
    const start = frame.link.tree.block(statements);
    return sourceRoutine(frame.link, body, parameters, new Outcome(result, null), start);
}
