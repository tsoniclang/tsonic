import { type Call, type ExpressionKind, Literal, Read } from "@core/bodies/expressions";
import { borrowPlace, readsUnion } from "./places.js";
import { separate } from "./separate.js";
import { bound } from "../operations/list.js";
import type { Selection } from "@program/targets/control/select";
import { proceed } from "../statements/exits.js";
import {
    type Activation,
    CopyValue,
    Deferred,
    Immediate,
    Lend,
    MoveValue,
    Simultaneous,
    type Suspension,
    type Use,
    type Location,
    SavedIndex,
} from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";
import type { CallSignature } from "@core/storage/signature";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { deliverUnion, storedView } from "../values/union.js";
import type { Source } from "../frame/source.js";
import { Error, type borrow, is, type mut, type uint32, type ImplicitlyCopyable } from "@platform/core";
import {
    Callable,
    DispatchSlot,
    type Invocation,
    type Target as SharedTarget,
    Task,
} from "@program/targets/control/bodies";
import { jobAt } from "../operations/job.js";
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import type { ClosureId, ClosureKey, InstanceKey } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import {
    Address,
    Builtin,
    Dispatch,
    type Expression,
    Indirect,
    Invoke,
    Launch,
    Truth,
    Variable,
    Chosen,
    IfValue,
    Optional,
    TailValue,
} from "../../tree/expression.js";
import { arrowPath, externalName } from "../../selection/names.js";
import { concat } from "../../platform/format.js";
import { callerArgument } from "../../layout/driver.js";
import { eventAt } from "../frame/events.js";
import { machineCall, storedInput } from "../operations/machine.js";
import { Hold } from "../../tree/statement.js";
import { operand } from "./expression.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { IdList } from "@base/identity/list";
import { Forms } from "../types/typing.js";
import { stable } from "../values/constant.js";
import { kindUnion } from "@types/domains/domains";
import { ArrowForm } from "../../tree/type.js";
import type { Run } from "../../tree/run.js";

// A union has no pointer form, so its read input still names the place of the
// owner here. Holding it takes the address. The view of its arm follows at the handoff.
function heldInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const lent = is<Lend>(use.access) ? use.mode.read() && use.place !== null : is<CopyValue>(use.access);
    const type = page.body.expression(use.expression).type;
    const union = is<Lend>(use.access) ? page.program.types.kind(type).same(kindUnion) : readsUnion(page, use);
    if (!lent || !union || storedView(page, use)) {
        return value;
    }
    return borrowPlace(frame, page, use, value, true);
}

// A changing loan of an element at a constant position. Selecting it has no effect, so the call itself can form it
// together with the loan of another element.
function constantElement(page: Source, use: Use): boolean {
    const place: borrow<Location | null> = use.place;
    if (place === null || !is<Lend>(use.access) || !use.mode.mutable()) {
        return false;
    }
    let element = false;
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        const part = rowAt(place.path, i);
        if (is<SavedIndex>(part)) {
            if (is<BindingRef>(part.index)) {
                return false;
            }
            element = true;
        }
    }
    return element;
}

// Loans of one call that shared grants together have the same number.
function jointGrant(page: Source, use: Use): uint32 | null {
    const activation: borrow<Activation | null> = use.activation;
    if (is<Simultaneous>(activation)) {
        return rowAt(activation.children, 0).position;
    }
    if (!constantElement(page, use)) {
        return null;
    }
    return is<Deferred>(activation) ? activation.child.position : use.expression.position;
}

export function prepareCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    const callee: borrow<Use | null> = call.callee;
    const dest = callee === null ? frame.expression(new Truth(false)) : operand(frame, page, callee);
    const receiver: borrow<Use | null> = call.receiver;
    if (receiver !== null) {
        values.append(operand(frame, page, receiver));
    }
    let holdsOwner = receiver !== null && is<MoveValue>(receiver.access) && receiver.save !== null;
    let through: uint32 | null = null;
    if (receiver !== null && is<Deferred>(receiver.activation)) {
        through = receiver.activation.child.position;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        const use = rowAt(call.inputs, i);
        const value = operand(frame, page, use);
        const laterValue =
            through !== null &&
            (!is<Lend>(use.access) || (is<Immediate>(use.activation) && !constantElement(page, use)));
        if (use.save === null && (laterValue || (holdsOwner && use.place === null && !use.mode.mutable()))) {
            const name = frame.fresh();
            const input = heldInput(frame, page, use, value);
            frame.statement(new Hold(name, input));
            const observed = frame.tree.read(name);
            values.append(jobAt(frame, page, call.target, i, observed));
        } else {
            values.append(jobAt(frame, page, call.target, i, value));
        }
        if (is<MoveValue>(use.access) && use.save !== null) {
            holdsOwner = true;
        }
        if (through !== null && through === use.expression.position) {
            through = null;
        }
        if (is<Deferred>(use.activation)) {
            through = use.activation.child.position;
        }
    }
    return dest;
}

// A result can lend out of this argument and outlive the statement. A literal then needs a lasting home.
function literalHome(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    return is<Literal>(kind) ? stable(frame.tree, new Forms(page.program, page.layout), kind.constant) : null;
}

export function handoff(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    separate(frame, page, eventAt(page.body, call.handoff), null);
    separate(frame, page, eventAt(page.body, call.invoke), null);
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    const signature: borrow<CallSignature | TypeId> = call.target.signature;
    const lends = is<Id<TypeRow>>(signature)
        ? is<Callable>(call.target.target) && page.program.types.resultBinding(signature).count() !== 0
        : !signature.content.owned();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const use: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        const deferred = is<Lend>(use.access) && !is<Immediate>(use.activation);
        const held = is<CopyValue>(use.access) && use.mode.read() && use.save !== null;
        if (deferred || held) {
            const value = values.at(i);
            const type = page.body.expression(use.expression).type;
            if (page.layout.pointer(type, use.mode) && (held || !frame.tree.isReference(value))) {
                values.replace(i, borrowPlace(frame, page, use, value, false));
            }
        }
        let wanted: TypeId | null = null;
        let address = false;
        if (is<Id<TypeRow>>(signature)) {
            if (
                is<Callable>(call.target.target) &&
                i >= offset &&
                i - offset < page.program.types.parameterCount(signature)
            ) {
                wanted = page.program.types.parameterType(signature, i - offset);
                address = page.layout.pointer(wanted, page.program.types.parameterAccess(signature, i - offset));
            } else if (is<MachineTarget>(call.target.target)) {
                wanted = storedInput(page.program.types, call.target.target, i);
            }
        } else {
            const input = page.program.input(page.program.at(signature.inputs, i));
            wanted = input.type;
            address = page.layout.pointer(input.type, input.content);
        }
        if (wanted !== null) {
            const supplied = values.at(i);
            const home = address && lends ? literalHome(frame, page, use) : null;
            const delivered = home ?? deliverUnion(frame, page, use, supplied, wanted);
            // The arm out of a lent union is a place, also when the union was lent.
            const selects =
                delivered.position !== supplied.position && !page.program.types.kind(wanted).same(kindUnion);
            const owned = !is<Lend>(use.access) && !held;
            if (address && (selects || owned) && !frame.tree.isReference(delivered)) {
                values.replace(i, borrowPlace(frame, page, use, delivered, true));
            } else {
                values.replace(i, delivered);
            }
        }
        const grant = jointGrant(page, use);
        if (grant !== null) {
            frame.tree.joint.insert(values.at(i).position, 0, grant);
        }
    }
    proceed(frame, page, call.handoff);
    if (call.target.requiresExecutor) {
        const owns = taskBody(frame, page, call) !== null;
        callerArgument(frame.tree, values, owns);
    }
}

class CallForm implements ImplicitlyCopyable {
    readonly form: ArrowForm;
    readonly fails: boolean | null;

    constructor(form: ArrowForm, fails: boolean | null) {
        this.form = form;
        this.fails = fails;
    }
}

// The arms of a choice can lend a changing function and a shared one. Each arm makes its own call then.
function throughValue(
    frame: mut<Frame>,
    page: Source,
    target: ExpressionId,
    args: Run<Expression>,
    call: CallForm,
): ExpressionId {
    const form = call.form;
    const home = frame.tree.expressionAt(target);
    if (form.exclusive && !form.consumes) {
        if (is<Address>(home) && is<IfValue>(frame.tree.expressionAt(home.place))) {
            // Each arm is a loan already.
            return throughValue(frame, page, home.place, args, call);
        }
        if (is<IfValue>(home) && !home.keepOption) {
            const yes = home.yes;
            let choice: IfValue;
            if (yes !== null) {
                const first = throughValue(frame, page, yes, args, call);
                choice = new IfValue(home.test, first, throughValue(frame, page, home.no, args, call));
            } else {
                const reads = sharedCallee(frame, page, home.test);
                const value = frame.expression(new Chosen());
                const first = indirectCall(frame, value, args, call, reads);
                choice = new IfValue(home.test, null, throughValue(frame, page, home.no, args, call));
                choice.present = home.present;
                choice.applied = first;
            }
            return frame.expression(choice);
        }
        if (is<TailValue>(home)) {
            const last = throughValue(frame, page, home.value, args, call);
            return frame.expression(new TailValue(home.before, last));
        }
        if (sharedCallee(frame, page, target)) {
            return indirectCall(frame, target, args, call, true);
        }
    }
    if (form.exclusive && !form.consumes && is<Variable>(home) && !home.take) {
        frame.tree.markWrite(home.name);
    }
    return indirectCall(frame, target, args, call, false);
}

function indirectCall(
    frame: mut<Frame>,
    target: ExpressionId,
    args: Run<Expression>,
    call: CallForm,
    reads: boolean,
): ExpressionId {
    let indirect = new Indirect(target, args, call.fails);
    indirect.form = call.form;
    indirect.reads = reads;
    return frame.expression(indirect);
}

function sharedCallee(frame: Frame, page: Source, id: ExpressionId): boolean {
    const row = frame.tree.expressionAt(id);
    if (is<Address>(row)) {
        return !row.mutable;
    }
    if (is<Optional>(row)) {
        const value = row.value;
        return value !== null && sharedCallee(frame, page, value);
    }
    if (is<IfValue>(row)) {
        return sharedCallee(frame, page, row.no);
    }
    return is<Variable>(row) && frame.lentRead(page, row.name);
}

export function invoke(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation: borrow<Invocation> = call.target;
    const destination: borrow<SharedTarget> = invocation.target;
    if (is<MachineTarget>(destination)) {
        return machineCall(frame, page, destination, call, values);
    }
    const callee: borrow<Use | null> = call.callee;
    const closure = directClosure(frame, page, call);
    if (closure !== null && rowCount(page.layout.selection.environment(closure)) === 0) {
        const native = new ArrowForm(true, "pointer", false, false, false);
        const run = frame.tree.expressions.run(values);
        const given = frame.tree.expressionAt(target);
        const item = is<Address>(given) ? given.place : target;
        return throughValue(frame, page, item, run, new CallForm(native, invocation.fails ? true : null));
    }
    if (closure !== null && callee !== null) {
        const type = page.program.closure(closure).type;
        let receiver = target;
        if (!page.program.callableOnce(type)) {
            const exclusive = page.layout.environments.mutates(closure);
            const given = frame.tree.expressionAt(target);
            const place = is<Address>(given) ? given.place : target;
            if (exclusive) {
                const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(
                    callee.expression,
                ).kind;
                if (is<Read>(read) && is<BindingRef>(read.root)) {
                    const name = frame.name(read.root);
                    frame.tree.markWrite(name);
                }
            }
            receiver = frame.expression(new Address(place, exclusive, false));
        }
        let inputs = new IdList<Expression>();
        inputs.append(receiver);
        for (let i: uint32 = 0; i < values.count(); i += 1) {
            inputs.append(values.at(i));
        }
        const path = page.layout.routines.closure(closure);
        const argumentsRun = frame.tree.expressions.run(inputs);
        return frame.expression(new Builtin(path, argumentsRun, invocation.fails));
    }
    const args = frame.tree.expressions.run(values);
    const fails = invocation.fails;
    let result: ExpressionId;
    if (is<Callable>(destination)) {
        if (callee === null) {
            throw new Error("Missing Rust callable value");
        }
        const type = page.body.expression(callee.expression).type;
        const form = page.layout.arrow(page.program, type);
        if (!form.pointer) {
            frame.tree.usage.invoke(arrowPath(type));
        }
        result = throughValue(frame, page, target, args, new CallForm(form, form.plain ? null : fails));
    } else if (is<DispatchSlot>(destination)) {
        const receiver: borrow<Use | null> = call.receiver;
        if (receiver === null) {
            throw new Error("Missing Rust dispatch receiver");
        }
        const type = page.body.expression(receiver.expression).type;
        const key = page.program.requirementAt(type, destination.position);
        const plain = page.layout.plainMethod(page.program, key);
        result = frame.expression(new Dispatch(destination.position, args, plain ? null : fails, null));
    } else if (is<Id<InstanceKey>>(destination)) {
        const own = page.body.id;
        if (is<Id<InstanceKey>>(own) && own.position === destination.position) {
            frame.recurse();
        }
        result = frame.expression(new Invoke(page.layout.routines.at(destination), args, fails));
    } else {
        const path = is<Id<ClosureKey>>(destination)
            ? page.layout.routines.closure(destination)
            : concat("crate::", externalName(destination));
        result = frame.expression(new Builtin(path, args, fails));
    }
    return result;
}

function directClosure(frame: Frame, page: Source, call: Call<Use, Invocation>): ClosureId | null {
    const callee: borrow<Use | null> = call.callee;
    if (!is<Callable>(call.target.target) || callee === null) {
        return null;
    }
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(callee.expression).kind;
    if (is<Read>(read) && is<BindingRef>(read.root)) {
        return frame.directTarget(read.root);
    }
    return null;
}

export function taskBody(frame: Frame, page: Source, call: Call<Use, Invocation>): uint32 | null {
    const target: borrow<SharedTarget> = call.target.target;
    const selection: borrow<Selection> = page.layout.selection;
    let index: uint32;
    if (is<Id<InstanceKey>>(target)) {
        index = selection.facts.bodies.instance(target);
    } else {
        const closure = is<Id<ClosureKey>>(target) ? target : directClosure(frame, page, call);
        if (closure === null) {
            return null;
        }
        index = selection.facts.bodies.closure(closure);
    }
    return is<Task>(selection.body(index, call.target.domain).form) ? index : null;
}

// The frame of the callee would contain the frame of this body again.
function ownCircle(page: Source, callee: uint32): boolean {
    const own = page.body.id;
    const selection: borrow<Selection> = page.layout.selection;
    let circle: uint32 | null = null;
    if (is<Id<InstanceKey>>(own)) {
        circle = selection.frameCircle(selection.facts.bodies.instance(own));
    } else if (is<Id<ClosureKey>>(own)) {
        circle = selection.frameCircle(selection.facts.bodies.closure(own));
    }
    const other = selection.frameCircle(callee);
    return circle !== null && other !== null && circle === other;
}

function pinned(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    const run = frame.tree.expressions.run(inputs);
    return frame.expression(new Builtin("std::boxed::Box::pin", run, false));
}

export function rawCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    future: boolean,
): ExpressionId | null {
    let values = new IdList<Expression>();
    const target = prepareCall(frame, page, call, values);
    const bounds = call.bounds;
    if (bounds !== null) {
        const event = eventAt(page.body, bounds);
        bound(frame, page, event, values.at(0));
        proceed(frame, page, bounds);
    }
    handoff(frame, page, call, values);
    const value = invoke(frame, page, call, target, values);
    if (value === null) {
        return null;
    }
    const callee: borrow<Use | null> = call.callee;
    if (callee !== null && callee.save !== null && is<Callable>(call.target.target)) {
        if (page.program.callableOnce(page.body.expression(callee.expression).type)) {
            frame.spend(callee.save);
        }
    }
    const producer = taskBody(frame, page, call);
    if (future) {
        return producer !== null && ownCircle(page, producer) ? pinned(frame, value) : value;
    }
    let result: ExpressionId = value;
    if (producer !== null) {
        const selected = page.layout.selection.body(producer, call.target.domain);
        const payload = page.program.types.argument(selected.signature.result.type, 0);
        result = frame.expression(new Launch(value, page.layout.releasePolicy(payload), "start", null, false));
    }
    if (call.target.retainsTask) {
        frame.tree.usage.invoke("crate::tsonic_driver::retain");
        return frame.expression(new Launch(result, 0, "retain", null, producer === null && call.target.fails));
    }
    return result;
}
