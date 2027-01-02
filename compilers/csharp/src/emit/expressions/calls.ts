import { externalExecutor } from "../../selection/runtime/executor.js";
import type { PassingMode } from "@types/rows/type-rows";
import { itemSlot, lendsParameter } from "../types/declared.js";
import { chosenCall, operationSlot, requiredCall, Passed, calledOn } from "../types/signature.js";
import type { Representatives } from "@program/targets/definitions";
import { dispatchKey } from "../../layout/view.js";
import { errorRole, resultRole } from "@program/targets/selection/suggestions";
import { Type } from "../../tree/type.js";
import { kindNever } from "@types/domains/domains";
import { sameStruct, tagged } from "../../layout/union.js";
import { armType } from "../../layout/typing.js";
import { callArguments, formalSlot } from "../types/signature.js";
import { optionalForm, Conversion } from "../values/optional.js";
import { deliverValue } from "../values/union.js";
import { type Frame, ArmBinding, directHome, loaded, mark, receive } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Call, type ExpressionKind, Read, Construct, type Coalesce, type Start } from "@core/bodies/expressions";
import {
    type Use,
    BoundCheck,
    Proven,
    TestOnly,
    MeasuredLength,
    type Event,
    type Outcome,
    Suspension,
    Path,
    type Location,
    Deref,
    SelectOnly,
} from "@program/targets/control/events";
import {
    type Invocation,
    type SelectedBody,
    signalFailed,
    Forward,
    Submissions,
    type Target,
    DispatchSlot,
    signalReplacement,
    nativeSignal,
    writtenSignal,
    Callable,
} from "@program/targets/control/bodies";
import { eventAt, nativeAt, emitGroup, decisionAt } from "../frame/events.js";
import type { Fault } from "@types/domains/operators";
import { indexCast, extentOf, type ElementUse } from "../values/array.js";
import { completeAt, enterCleanup, failAt, completedAt } from "../cleanup/entries.js";
import { MachineTarget } from "@core/operations/machine";
import { emitMachine } from "./machine.js";
import {
    Invoke,
    Child,
    DefaultValue,
    Syntax,
    Reference,
    Literal,
    FieldAccess,
    type Expression,
    BoundFailure,
    CheckedElement,
    TaskStart,
    placeStep,
} from "../../tree/expression.js";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceKey, ClosureKey } from "@core/storage/key";
import { mode } from "../frame/bindings.js";
import { calledForm, calledResult } from "../types/callable.js";
import type { CallableFamily, CallableForm } from "../../tree/callable.js";
import { rowCount, rowAt } from "@platform/list";
import { CallSignature } from "@core/storage/signature";
import { storedArgument } from "../../selection/generic.js";
import { retainedLoan, selectedResult, resultType, bindingLoan, wholeUnion } from "../../layout/loan.js";
import { Arrive, sameResidual } from "@program/targets/control/cleanup";
import { ContentCall } from "../cleanup/general.js";
import { Evaluate, Raise, Declare, Assign, Try, If } from "../../tree/statement.js";
import { closePaused } from "../suspension/close.js";
import { BindingRef, Observe, samePoint, type ExpressionRef, type Point } from "@core/bodies/structure";
import type { Selection } from "@program/targets/publication/select";
import { droppedHome, observe, ownedCall, save } from "./places.js";

export function handoff(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, values: mut<uint32[]>): void {
    const bounds = call.bounds;
    if (bounds !== null) {
        const event = eventAt(source.body, bounds);
        separateBound(frame, source, event, values[0], values[1]);
    }
    completeAt(frame, source, call.handoff);
}

export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    id: ExpressionRef,
): uint32 {
    const entry = source.body.expression(id);
    const destination = entry.type;
    const signature = call.target.signature;
    // The closed instance can return just the members selected by a proof.
    // Its result must survive the invocation cleanup in its own representation.
    const target: borrow<Target> = call.target.target;
    const wanted = frame.type;
    const formal =
        is<CallSignature>(signature) && !source.program.types.kind(signature.result).same(kindNever)
            ? is<Id<InstanceKey>>(target)
                ? formalSlot(source, frame.scopes, id, target, new Passed(signature.result, null, null))
                : is<Id<ExternalKey>>(target)
                  ? operationSlot(
                        source,
                        frame.scopes,
                        calledOn(call, id),
                        target,
                        new Passed(signature.result, null, null),
                    )
                  : armType(source.layout.shapes, signature.result)
            : null;
    const narrow =
        is<CallSignature>(signature) &&
        formal !== null &&
        signature.content.owned() &&
        tagged(source.program, destination) &&
        (formal.optional !== wanted.optional || !sameStruct(source.program, signature.result, destination))
            ? signature.result
            : null;
    const home = frame.resultHome;
    if (narrow !== null) {
        frame.resultHome = null;
    }
    if (
        formal !== null &&
        (narrow !== null ||
            (formal.argument && formal.scalar && is<Id<InstanceKey>>(target)) ||
            (optionalForm(formal) && is<Id<InstanceKey> | Id<ExternalKey>>(target)))
    ) {
        frame.type = formal;
    }
    const ready = writeInvocation(frame, source, call, values, id);
    frame.resultHome = home;
    if (narrow !== null) {
        return deliverValue(frame, source, new Conversion(narrow, destination), ready, wanted);
    }
    return ready;
}

function invocationResult(source: Source, target: Target, type: Type, method: uint32): Type {
    const groups: borrow<Representatives> = source.layout.shapes.table.routines.groups;
    if (is<DispatchSlot>(target)) {
        return selectedResult(groups, type, target.result, false);
    }
    const selected: borrow<Selection> = source.layout.shapes.selected;
    const body = source.layout.shapes.body(method);
    const whole = lendsParameter(source.layout.shapes, body) || wholeUnion(selected.unions.result(method));
    return selectedResult(groups, type, body.signature.result, whole);
}

function writeInvocation(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    id: ExpressionRef,
): uint32 {
    const kernel: borrow<Forward | Submissions | null> = source.body.expression(id).kernel;
    const invocation: borrow<Invocation> = call.target;
    const target: borrow<Target> = invocation.target;
    const event = eventAt(source.body, call.invoke);
    if (is<MachineTarget>(target)) {
        const machine = emitMachine(frame, source, call, values, event);
        const result = protectedValue(frame, source, event, machine, "");
        return finishValue(frame, source, call.invoke, result, "");
    }
    if (is<Submissions>(kernel)) {
        throw new Error("Device submission survived C# selection");
    }
    const executor =
        is<Id<ExternalKey>>(target) && source.program.external(target).rules.effects.runtime === null
            ? externalExecutor(source.program, source.layout.shapes.selected, target)
            : invocation.requiresExecutor;
    let code = new Invoke(0, executor);
    let form: CallableForm | null = null;
    let first: uint32 = 0;
    if (is<Forward>(kernel)) {
        code.method = kernel.number;
    } else if (is<Id<ExternalKey>>(target)) {
        code.native = true;
        code.method = source.layout.shapes.table.routines.operation(target) ?? target.position;
        const worker = invocation.scopedWorker;
        if (worker !== null) {
            code.scopedWorker = source.layout.shapes.selected.facts.bodies.instance(worker);
        }
    } else if (is<Id<InstanceKey>>(target)) {
        code.method = source.layout.shapes.table.routines.first(target.position);
        const required = requiredCall(source.layout.shapes, frame.scopes, source.body, id, target);
        if (required === null) {
            callArguments(source, frame.scopes, id, target, code);
        } else {
            code.policy = required.method;
        }
    } else if (is<Id<ClosureKey>>(target)) {
        const arrow = source.layout.shapes.selected.facts.bodies.closure(target);
        code.method = source.layout.shapes.table.routines.first(arrow);
    } else if (is<DispatchSlot>(target)) {
        const receiver: borrow<Use | null> = call.receiver;
        if (receiver === null) {
            throw new Error("No receiver for selected dispatch");
        }
        code.method = source.body.expression(receiver.expression).type.position;
        code.slot = target.position;
        code.direct = false;
    } else {
        const callee: borrow<Use | null> = call.callee;
        if (callee === null) {
            throw new Error("A callable invocation requires a callee");
        }
        const local = localCall(frame, source, callee);
        if (local !== null) {
            code.method = local;
            code.lexical = true;
        } else {
            form = calledForm(source.layout.shapes, frame.scopes, source.body, callee.expression);
            code.callee = new Child(values[0]);
            code.family = form.family;
        }
        first = 1;
    }
    code.retainsTask = invocation.retainsTask;
    const receiver: borrow<Use | null> = call.receiver;
    if (receiver !== null) {
        const value = values[first];
        const type = frame.routine.expressionTypes[value];
        code.arguments.push(new Child(value));
        const fresh = is<Invoke>(frame.routine.expressions[value]) && ownedCall(source, receiver);
        code.modes.push(fresh ? "" : receiverMode(source, receiver, type, is<DispatchSlot>(target)));
        first += 1;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        const use = rowAt(call.inputs, i);
        const value = values[first + i];
        const type = frame.routine.expressionTypes[value];
        code.arguments.push(new Child(value));
        if (form !== null) {
            const passed = source.layout.callables.families[form.family].mode(i);
            code.modes.push(passed === "ref " ? passed : "");
            continue;
        }
        code.modes.push(
            type.address || type.view || (use.mode.read() && (!type.interior || type.union))
                ? ""
                : mode(use.mode, type.interior),
        );
    }
    const signature = invocation.signature;
    let direct = is<Id<InstanceKey> | Id<ClosureKey>>(target);
    let reference = "";
    if (is<CallSignature>(signature) && is<Id<ExternalKey>>(target)) {
        const output = resultType(frame.type, signature.content.read(), signature.content.owned(), true);
        const field =
            output.address &&
            receiver !== null &&
            storedArgument(source.program, source.program.external(target).application.owner, signature.result);
        if (field) {
            code.modes[0] = frame.storedResult !== null ? "project" : "";
        }
        direct = field && frame.storedResult === null;
        if (!direct) {
            frame.type = output;
        }
    } else if (form !== null) {
        reference = functionResult(frame, form, source.layout.callables.families[form.family]);
    } else if (!is<Id<ExternalKey>>(target)) {
        const output = invocationResult(source, target, frame.type, code.method);
        // The answers to one member of a policy keep the loan that they return, or none of them does.
        if (output.refReturn.isEmpty() && (output.address || code.policy.isEmpty())) {
            frame.type = output;
        } else if (output.lentOptional && code.policy.isEmpty()) {
            frame.type = output;
            frame.type.address = false;
            frame.type.refReturn = "";
        }
    }
    const choice =
        is<Id<InstanceKey>>(target) && code.policy.isEmpty()
            ? chosenCall(source.layout.shapes, frame.scopes, source.body, id, target)
            : null;
    const value = choice === null ? frame.add(move(code)) : frame.add(memberCall(choice.method, values));
    const type = frame.routine.expressionTypes[value];
    if (is<CallSignature>(signature) && direct) {
        reference = lentResult(signature.content, type);
    }
    const result = protectedValue(frame, source, event, value, reference);
    const ready = finishValue(frame, source, call.invoke, result, reference);
    return frame.storedResult !== null ? ready : loaded(frame, ready);
}

// The result of Invoke has the form of the function type. Gives how a local names it.
function functionResult(frame: mut<Frame>, form: CallableForm, family: CallableFamily): string {
    const output = calledResult(form, family);
    frame.type = output;
    if (output.refReturn.isEmpty()) {
        return "";
    }
    frame.type.address = false;
    frame.type.refReturn = "";
    return output.refReturn === "ref " ? "ref " : "in ";
}

// How a local names a result that is a loan. The type can already say it.
function lentResult(content: PassingMode, type: Type): string {
    if (content.owned() || type.view || type.address || type.unionLoan) {
        return "";
    }
    if (content.mutable() || type.interior) {
        return "ref ";
    }
    return type.scalar || type.union || type.nullable() || bindingLoan(type) ? "" : "in ";
}

// KItems.Hash(key)
export function memberCall(method: string, values: uint32[]): Syntax {
    let parts: string[] = [method + "("];
    let inputs: uint32[] = [];
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        inputs.push(values[i]);
        parts.push(i + 1 === values.len() ? ")" : ", ");
    }
    return new Syntax(move(parts), move(inputs));
}

// The old contents end before the call fills their place.
function replaceContents(frame: mut<Frame>, source: Source, event: Event, call: uint32): void {
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const contents = event.at(group.representative).replacement;
        const arm = frame.routine.child();
        frame.routine.enter(arm);
        if (contents !== null && !is<Arrive>(source.cleanup.first(contents))) {
            enterCleanup(frame, source, contents, new ContentCall(call));
            frame.emission.handle(event, group, signalReplacement, writtenSignal);
        } else {
            frame.emit(new Evaluate(call));
            frame.performed = call;
        }
        frame.routine.leave();
        emitGroup(frame, event, group, rowCount(groups), arm);
    }
}

// What a ref local names until the protected call gives its place. A reference to nothing can name every later place. A
// reference to a local of this block could not leave the block.
function emptyPlace(frame: mut<Frame>, type: Type, reference: string): uint32 {
    if (reference === "in " && !type.stackOnly && !type.view) {
        return frame.add(placeStep([`global::Tsonic.Runtime.Absent.Of<${type.keyword}>()`], []));
    }
    const reserve = frame.temporary(type, resultRole.names(frame.names));
    const initial = frame.add(new DefaultValue());
    frame.emit(new Declare(reserve, initial, false));
    return frame.add(new Reference(reserve));
}

// The local that gets the reference of a protected call. In one side of a choice it stands in front of the choice.
function emptyHome(frame: mut<Frame>, type: Type, reference: string): uint32 {
    const current = frame.routine.current;
    const lead = frame.lead;
    if (lead !== null) {
        frame.routine.enter(lead);
    }
    const empty = emptyPlace(frame, type, reference);
    const result = frame.hold(empty, reference, frame.names);
    frame.routine.enter(current);
    const held: borrow<Expression> = frame.routine.expressions[result];
    const slot: uint32 | null = is<Reference>(held) && !held.constant ? held.slot : null;
    if (slot !== null) {
        frame.routine.confine(slot);
    }
    return result;
}

export function protectedValue(
    frame: mut<Frame>,
    source: Source,
    operation: Event | Suspension,
    call: uint32,
    reference: string,
): uint32 {
    const event: borrow<Event> = is<Suspension>(operation) ? eventAt(source.body, operation.point) : operation;
    if (!event.reachable) {
        return call;
    }
    nativeAt(frame, source, event, signalFailed);
    const groups = source.cleanup.nativeGroups(event);
    let replacement = false;
    let fails = false;
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const choices = event.at(rowAt(groups, i).representative);
        const contents = choices.replacement;
        if (contents !== null) {
            if (is<Arrive>(source.cleanup.first(contents))) {
                frame.emission.handle(event, rowAt(groups, i), signalReplacement, nativeSignal);
            } else {
                replacement = true;
            }
        }
        if (is<Path>(choices.failed)) {
            fails = true;
        }
    }
    if (replacement) {
        replaceContents(frame, source, event, call);
        return call;
    }
    const closing = is<Suspension>(operation) ? closePaused(frame, source, operation) : null;
    let handler: uint32 | null = null;
    if (fails) {
        const block = frame.routine.child();
        frame.routine.enter(block);
        failAt(frame, source, event);
        if (frame.routine.blocks[block].nodes.len() !== 0) {
            frame.emit(new Raise(null));
            handler = block;
        }
        frame.routine.leave();
    }
    if (handler === null && closing === null) {
        return call;
    }
    const body = frame.routine.child();
    const type = frame.routine.expressionTypes[call];
    // The protected result and references to it have the call's actual
    // form. A range of a span can differ from the enclosing expression.
    const enclosing = frame.type;
    frame.type = type;
    let result = call;
    if (type.keyword === "void") {
        frame.routine.enter(body);
        frame.emit(new Evaluate(call));
        frame.performed = call;
    } else if (!reference.isEmpty()) {
        result = emptyHome(frame, type, reference);
        frame.routine.enter(body);
        frame.emit(new Assign(result, call, "= ref"));
    } else {
        const home = is<Suspension>(operation) ? null : directHome(frame, type);
        if (home === null) {
            const target = frame.temporary(type, frame.names ?? resultRole.names(null));
            frame.emit(new Declare(target, null, false));
            result = frame.add(new Reference(target));
        } else {
            result = receive(frame, home);
        }
        frame.routine.enter(body);
        frame.emit(new Assign(result, call, "="));
    }
    frame.routine.leave();
    frame.type = enclosing;
    let cleanup: uint32 | null = null;
    if (
        handler !== null &&
        closing === null &&
        !is<Suspension>(operation) &&
        reference.isEmpty() &&
        rowCount(groups) === 1 &&
        is<Invoke>(frame.routine.expressions[call]) &&
        !type.storage() &&
        !type.address &&
        !type.view &&
        !type.stackOnly
    ) {
        const failure: borrow<Outcome | null> = event.at(rowAt(groups, 0).representative).failed;
        if (is<Path>(failure)) {
            const first = source.cleanup.first(failure.transfer.entry);
            if (!is<Arrive>(first)) {
                cleanup = first.position;
            }
        }
    }
    const open = frame.routine.blocks[frame.routine.current].open;
    if (cleanup !== null && open !== null && sameResidual(source.cleanup, open.cleanup, cleanup)) {
        frame.routine.continueRegion(body);
        return result;
    }
    let guarded = new Try(body, null, handler, null);
    guarded.closing = closing;
    frame.emit(move(guarded));
    if (cleanup !== null) {
        frame.routine.openRegion(cleanup, body);
    }
    return result;
}

// The local function of C# behind a name. Every other function value is an object.
export function localCall(frame: Frame, source: Source, callee: Use): uint32 | null {
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(callee.expression).kind;
    const root = is<Read>(node) ? node.root : null;
    if (!is<BindingRef>(root) || !source.body.binding(root).storage.directCallOnly) {
        return null;
    }
    return frame.homes.functions.get(root.position);
}

function branchDecision(frame: Frame, point: Point): boolean {
    for (let i = frame.branchDecisions.len(); i !== 0; i -= 1) {
        if (samePoint(frame.branchDecisions[i - 1], point)) {
            return true;
        }
    }
    return false;
}

function inScope(frame: Frame, local: uint32): boolean {
    const scope = frame.routine.variables[local].scope;
    let at = frame.routine.current;
    while (at !== scope) {
        const parent = frame.routine.blocks[at].parent;
        if (at === parent) {
            return false;
        }
        at = parent;
    }
    return true;
}

function narrowedRead(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    const entry = source.body.expression(use.expression);
    const proof = entry.narrowing;
    if (proof === null || frame.storedResult !== null || !branchDecision(frame, proof.decision)) {
        return value;
    }
    const path: borrow<Expression> = frame.routine.expressions[value];
    if (!is<Syntax>(path) || !path.projection || path.children.len() !== 1) {
        return value;
    }
    const base = path.children[0];
    const input: borrow<Expression> = frame.routine.expressions[base];
    if (!is<Reference>(input) || input.constant || input.fields.len() !== 0) {
        return value;
    }
    const subject = input.slot;
    const owner = frame.routine.expressionTypes[base];
    const descriptor = owner.unionLoan;
    if ((!descriptor && !owner.union) || frame.type.indirect || frame.type.interior || frame.type.address) {
        return value;
    }
    const arm = entry.type.position;
    for (let i = frame.narrowed.len(); i !== 0; i -= 1) {
        const bound = frame.narrowed[i - 1];
        if (
            bound.subject === subject &&
            bound.arm === arm &&
            bound.taken === proof.taken &&
            samePoint(bound.decision, proof.decision) &&
            inScope(frame, bound.local)
        ) {
            return frame.add(new Reference(bound.local));
        }
    }
    const local = frame.routine.variables.len();
    const snapshot = descriptor && frame.type.scalar;
    const result = frame.hold(value, snapshot ? "" : "in ", entry.names);
    frame.narrowed.push(new ArmBinding(proof.decision, proof.taken, subject, arm, local));
    return result;
}

export function finishObservation(frame: mut<Frame>, source: Source, use: Use, value: uint32, stored: boolean): uint32 {
    const saved = use.save;
    decisionAt(frame, source, use.decision);
    if (!eventAt(source.body, use.observe).reachable) {
        return value;
    }
    const outer = frame.type;
    frame.type = frame.routine.expressionTypes[value];
    const place: borrow<Location | null> = source.body.place(use);
    const through =
        place !== null && rowCount(place.path) !== 0 && is<Deref>(rowAt(place.path, rowCount(place.path) - 1));
    const held =
        saved !== null && retainedLoan(source.layout.shapes.table.routines.groups, source.body.binding(saved).storage);
    // A selected place can be the loan itself, so that a store gives it another location.
    const loads = !stored && (through || (!held && !is<SelectOnly>(use.access)));
    let operand = loads ? loaded(frame, value) : value;
    if (!stored && saved === null && use.mode.read() && operand === value) {
        operand = narrowedRead(frame, source, use, value);
    }
    if (is<SelectOnly>(use.access) && use.save === null) {
        const child: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
        if (is<Construct<Use>>(child)) {
            const slot = frame.homes.local(child.receiver);
            const current: borrow<Expression> = frame.routine.expressions[operand];
            const binding = source.body.binding(child.receiver);
            if (
                (!is<Reference>(current) || current.constant || current.slot !== slot) &&
                source.layout.shapes.selected.facts.hasDuty(binding.type)
            ) {
                frame.emit(new Declare(slot, operand, false));
                frame.type = frame.routine.variables[slot].type;
                operand = frame.add(new Reference(slot));
            }
        }
    }
    const at = eventAt(source.body, use.observe);
    const evaluated = is<Observe>(at.phase) ? protectedValue(frame, source, at, operand, "") : operand;
    const observed = observe(frame, source, use, evaluated);
    const result =
        frame.routine.expressionTypes[observed].keyword === "void" ? observed : save(frame, source, use, observed);
    const producer: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    const atCall = is<Call<Use, Invocation>>(producer) && samePoint(use.observe, producer.invoke);
    const dropped = droppedHome(frame, use) !== null;
    if (use.discarded && (saved !== null || dropped)) {
        frame.performed = result;
    }
    const whole = !stored && !is<SelectOnly>(use.access) ? loaded(frame, result) : result;
    const completes = !atCall && completedAt(source, use.observe);
    let observedValue = whole;
    if (completes) {
        const prefix = frame.routine.child();
        frame.routine.enter(prefix);
        completeAt(frame, source, use.observe);
        frame.routine.leave();
        if (frame.routine.blocks[prefix].nodes.len() !== 0) {
            if (
                use.save === null &&
                !dropped &&
                use.mode.owned() &&
                frame.routine.expressionTypes[whole].keyword !== "void"
            ) {
                observedValue = frame.hold(whole, "", source.body.expression(use.expression).names);
            }
            frame.routine.appendPrefix(prefix);
        }
    }
    frame.type = outer;
    const conversion = use.convert;
    if (conversion !== null) {
        const valueAt = eventAt(source.body, conversion);
        const converted = protectedValue(frame, source, valueAt, observedValue, "");
        return finishValue(frame, source, conversion, converted, "");
    }
    return observedValue;
}

// The input of the body that an argument fills. A listed receiver is the first argument.
export function inputOf(body: SelectedBody, listed: boolean, index: uint32): BindingRef {
    const receiver = body.signature.receiver;
    return listed && index === 0 && receiver !== null
        ? receiver
        : rowAt(body.signature.parameters, listed ? index - 1 : index);
}

// A value made for the call and lent to a parameter that another application changes inside: see(new Plain(3)). C# passes
// it with ref, which takes a variable only. Shared asks for no home, since this application only reads the value.
export function madeForPlace(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Call<Use, Invocation>,
    index: uint32,
): boolean {
    const use = rowAt(node.inputs, index);
    const target: borrow<Target> = node.target.target;
    if (!is<Id<InstanceKey>>(target) || !made(source, use)) {
        return false;
    }
    const signature = node.target.signature;
    const listed = is<CallSignature>(signature) && signature.receiver && node.receiver === null;
    const body = source.layout.shapes.body(source.layout.shapes.selected.facts.bodies.instance(target));
    const input = inputOf(body, listed, index);
    const passed = new Passed(body.binding(input).type, input, null);
    return body.binding(input).mode.read() && formalSlot(source, frame.scopes, id, target, passed).interior;
}

function made(source: Source, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(use.expression).kind;
    if (!use.mode.read() || use.save !== null) {
        return false;
    }
    if (is<Call<Use, Invocation>>(kind)) {
        const signature = kind.target.signature;
        return is<CallSignature>(signature) && signature.content.owned();
    }
    return is<Construct<Use>>(kind);
}

// The variable for such a value.
export function changingPlace(frame: mut<Frame>, source: Source, use: Use, value: uint32): uint32 {
    const place = made(source, use) ? frame.hold(value, "", source.body.expression(use.expression).names) : value;
    frame.routine.expressionTypes[place].interior = true;
    return place;
}

// The arguments before it are evaluated before it. A place keeps its name.
export function settleEarlier(frame: mut<Frame>, values: mut<uint32[]>): void {
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        const row: borrow<Expression> = frame.routine.expressions[values[i]];
        const reached = is<Reference | Literal | FieldAccess>(row) || (is<Syntax>(row) && row.projection);
        if (!reached) {
            values[i] = frame.keep(values[i]);
        }
    }
}

export function argumentBody(source: Source, node: Call<Use, Invocation>): uint32 | null {
    const target: borrow<Target> = node.target.target;
    const callee: borrow<Use | null> = node.callee;
    let direct = false;
    if (callee !== null) {
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(
            callee.expression,
        ).kind;
        if (is<Read>(kind) && is<BindingRef>(kind.root)) {
            direct = source.body.binding(kind.root).storage.directCallOnly;
        }
    }
    const formalTarget = is<Callable>(target)
        ? direct
            ? target.known
            : null
        : is<Id<InstanceKey> | Id<ClosureKey>>(target)
          ? target
          : null;
    if (is<Id<InstanceKey> | Id<ClosureKey>>(formalTarget)) {
        const selection: borrow<Selection> = source.layout.shapes.selected;
        return is<Id<InstanceKey>>(formalTarget)
            ? selection.facts.bodies.instance(formalTarget)
            : selection.facts.bodies.closure(formalTarget);
    }
    return null;
}

export function dispatchLocation(source: Source, node: Call<Use, Invocation>, index: uint32): boolean {
    const target: borrow<Target> = node.target.target;
    if (!is<DispatchSlot>(target)) {
        return false;
    }
    const binding: borrow<Use | null> = node.receiver;
    if (binding === null) {
        return false;
    }
    const identity = source.body.expression(binding.expression).type.position;
    const key = dispatchKey(identity, target.position);
    return source.layout.locations.containsKey(key) && source.layout.locations[key].contains(index);
}

function separateBound(frame: mut<Frame>, source: Source, event: Event, receiver: uint32, index: uint32): void {
    const check: borrow<BoundCheck | Fault | null> = event.check;
    if (is<BoundCheck>(check) && !is<Proven>(check.policy) && (source.layout.test || !is<TestOnly>(check.policy))) {
        const length = is<MeasuredLength>(check.length)
            ? measured(frame, source, check.length, receiver)
            : extentOf(frame, receiver);
        checkBound(frame, source, event, index, length);
    } else {
        nativeAt(frame, source, event, signalFailed);
    }
}

function nativeBound(source: Source, event: Event, measurement: boolean): boolean {
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const choice = event.at(rowAt(groups, i).representative);
        const outcome: borrow<Outcome | null> = choice.completed;
        if (
            choice.replacement !== null ||
            (measurement && is<Path>(outcome) && !is<Arrive>(source.cleanup.first(outcome.transfer.entry)))
        ) {
            return false;
        }
    }
    return true;
}

export function checkedElement(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    receiver: uint32,
    use: ElementUse,
): uint32 | null {
    const index = use.index;
    const type = frame.routine.expressionTypes[receiver];
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (
        !is<BoundCheck>(check) ||
        is<Proven>(check.policy) ||
        (!source.layout.test && is<TestOnly>(check.policy)) ||
        check.inclusive ||
        !event.reachable ||
        frame.storedResult !== null ||
        (!type.block && !type.view) ||
        !type.inlineStorage.isEmpty() ||
        (!type.view && !type.listForm.isEmpty()) ||
        !nativeBound(source, event, false)
    ) {
        separateBound(frame, source, event, receiver, index);
        return null;
    }
    if (is<MeasuredLength>(check.length)) {
        const length = check.length;
        if (!nativeBound(source, eventAt(source.body, length.at), true)) {
            separateBound(frame, source, event, receiver, index);
            return null;
        }
        completeAt(frame, source, length.at);
    }
    nativeAt(frame, source, event, signalFailed);
    const fault = boundFailure(frame, source, event, true);
    if (fault !== null) {
        const length = extentOf(frame, receiver);
        guardBound(frame, index, length, false, fault);
        return null;
    }
    const outer = frame.type;
    frame.type = itemSlot(source.layout.shapes, frame.scopes, type, use.element);
    const result = frame.value(new CheckedElement(receiver, index), mark(source, source.body.site(event.point)));
    frame.type = outer;
    return result;
}

export function checkBound(frame: mut<Frame>, source: Source, event: Event, index: uint32, length: uint32): void {
    nativeAt(frame, source, event, signalFailed);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    if (!event.reachable) {
        return;
    }
    if (is<BoundCheck>(check)) {
        if (is<Proven>(check.policy) || (!source.layout.test && is<TestOnly>(check.policy))) {
            return;
        }
    } else {
        const groups = source.cleanup.nativeGroups(event);
        let fails = false;
        for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
            if (is<Path>(event.at(rowAt(groups, i).representative).failed)) {
                fails = true;
            }
        }
        if (!fails) {
            return;
        }
    }
    const fault = boundFailure(frame, source, event, false);
    if (fault !== null) {
        guardBound(frame, index, length, !is<BoundCheck>(check) || check.inclusive, fault);
    }
}

function boundFailure(frame: mut<Frame>, source: Source, event: Event, element: boolean): uint32 | null {
    frame.requests.runtime.faults = true;
    const fault = frame.routine.child();
    frame.routine.enter(fault);
    failAt(frame, source, event);
    if (element && frame.routine.blocks[fault].nodes.len() === 0) {
        frame.routine.leave();
        return null;
    }
    const error = frame.value(new BoundFailure(), mark(source, source.body.site(event.point)));
    frame.emit(new Raise(error));
    frame.routine.leave();
    return fault;
}

function guardBound(frame: mut<Frame>, index: uint32, length: uint32, inclusive: boolean, fault: uint32): void {
    const op = inclusive ? " > " : " >= ";
    const cast = indexCast(frame, index);
    const condition = frame.add(new Syntax([cast, op, ""], [index, length]));
    frame.emit(new If(condition, fault, null));
}

function measured(frame: mut<Frame>, source: Source, length: MeasuredLength, receiver: uint32): uint32 {
    const home = frame.homes.local(length.binding);
    const value = extentOf(frame, receiver);
    frame.emit(new Declare(home, value, false));
    completeAt(frame, source, length.at);
    return frame.add(new Reference(home));
}

function received(frame: Frame, value: uint32): boolean {
    const current: borrow<Expression> = frame.routine.expressions[value];
    return frame.received !== null && is<Reference>(current) && current.plainLocal() && current.slot === frame.received;
}

export function finishValue(
    frame: mut<Frame>,
    source: Source,
    at: Point | null,
    value: uint32,
    reference: string,
): uint32 {
    if (at === null) {
        return value;
    }
    const completes = completedAt(source, at);
    if (!completes) {
        return value;
    }
    const block = frame.routine.child();
    frame.routine.enter(block);
    completeAt(frame, source, at);
    frame.routine.leave();
    if (frame.routine.blocks[block].nodes.len() === 0) {
        return value;
    }
    const type = frame.routine.expressionTypes[value];
    let held = value;
    if (type.keyword === "void") {
        if (frame.performed === null || frame.performed !== value) {
            frame.emit(new Evaluate(value));
        }
        frame.performed = value;
    } else if (!reference.isEmpty() || !received(frame, value)) {
        const home = frame.resultHome;
        const local =
            home === null || !reference.isEmpty() || frame.receives(home.local)
                ? null
                : home.selected
                  ? home.local
                  : directHome(frame, type);
        if (local === null) {
            held = frame.hold(value, reference, frame.names);
        } else {
            frame.emit(new Declare(local, value, false));
            frame.received = local;
            const previous = frame.type;
            frame.type = frame.routine.variables[local].type;
            held = frame.add(new Reference(local));
            frame.type = previous;
        }
    }
    frame.routine.appendPrefix(block);
    return held;
}

function receiverMode(source: Source, receiver: Use, type: Type, dispatch: boolean): string {
    if (type.address || type.view || dispatch) {
        return "";
    }
    if (
        receiver.mode.read() &&
        !type.interior &&
        (source.body.place(receiver) === null || type.scalar || type.borrowed || type.union || bindingLoan(type))
    ) {
        return "";
    }
    return mode(receiver.mode, type.interior);
}

// The left side always has a value.
export function presentLeft(
    frame: mut<Frame>,
    source: Source,
    node: Coalesce<Use>,
    first: uint32,
    reference: string,
): uint32 {
    const acquire = node.acquire;
    let value = first;
    if (acquire !== null) {
        if (node.left.save === null) {
            value = frame.once(first, reference, source.body.expression(node.left.expression).names);
        }
        completeAt(frame, source, acquire);
    }
    return finishValue(frame, source, node.installs.yes, value, reference);
}

// A task that the program does not wait for reports its failure itself.
export function startBackground(frame: mut<Frame>, source: Source, node: Start<Use>, task: uint32): uint32 {
    const report = source.layout.shapes.selected.facts.driver.report;
    if (report === null) {
        throw new Error("Missing report for a background statement");
    }
    const held = frame.hold(task, "", source.body.expression(node.task.expression).names);
    const body = frame.routine.child();
    frame.routine.enter(body);
    const operation = frame.add(new TaskStart(held));
    frame.emit(new Evaluate(operation));
    frame.routine.leave();
    const handler = frame.routine.child();
    frame.routine.enter(handler);
    const fault = frame.temporary(new Type("global::Tsonic.Runtime.Fault"), errorRole.names(null));
    const method = source.layout.shapes.selected.facts.bodies.instance(report);
    let call = new Invoke(method, source.layout.shapes.selected.facts.needsExecutor(method));
    call.arguments.push(new Reference(fault));
    call.arguments.push(new Child(frame.add(new Syntax(["true"], []))));
    call.modes.push("");
    call.modes.push("");
    const notify = frame.add(move(call));
    frame.emit(new Evaluate(notify));
    frame.routine.leave();
    frame.emit(new Try(body, fault, handler, null));
    frame.performed = operation;
    return operation;
}
