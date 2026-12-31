import { type ImplicitlyCopyable, type borrow, Error, is, type uint32, type mut } from "@platform/core";
import type { SourceSite } from "@program/rows/program";
import { whichConstructor } from "../adapters/apply.js";
import { member, invoke as invokeNative, reference, typeValue, type ExpressionId } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";
import {
    type Target,
    type Submissions,
    Device,
    Callable,
    DispatchSlot,
    Forward,
    type Expression as SelectedExpression,
    type Invocation,
} from "@program/targets/control/bodies";
import type { Call, ExpressionKind } from "@core/bodies/expressions";
import {
    type Activation,
    Immediate,
    MoveValue,
    type Use,
    type Suspension,
    CopyValue,
    type Location,
    SavedIndex,
} from "@program/targets/control/events";
import { foreignCall } from "../adapters/foreign.js";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceKey, ClosureKey, ClosureId } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import { rowCount, rowAt } from "@platform/list";
import { prepareLibrary } from "../adapters/library.js";
import { deviceCall } from "../adapters/device.js";
import { machineCall } from "../operations/machine.js";
import { cellInput, valueType, contentType } from "../types/typing.js";
import { callResult, complete } from "../statements/exits.js";
import { viewCall } from "../values/view.js";
import { adoptArrow } from "../frame/bindings.js";
import { heldRead, holding, type Frame, heldChange, exposed, heldAs, heldValue } from "../frame/frame.js";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import { CallSignature } from "@core/storage/signature";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { BindingRef } from "@core/bodies/structure";
import { Literal, Read } from "@core/bodies/expressions";
import { TextConstant } from "@core/storage/constant";
import { Binding } from "../../tree/binding.js";
import { Variable } from "../../tree/statement.js";

export class PreparedCall implements ImplicitlyCopyable {
    readonly target: ExpressionId | null;
    // The value that is called, or the captures of an arrow that is called by its name.
    readonly callee: ExpressionId | null;
    readonly direct: boolean;
    readonly site: SourceSite;
    readonly diagnostic: string | null;
    constructor(
        target: ExpressionId | null,
        callee: ExpressionId | null,
        direct: boolean,
        site: SourceSite,
        diagnostic: string | null,
    ) {
        this.target = target;
        this.callee = callee;
        this.direct = direct;
        this.site = site;
        this.diagnostic = diagnostic;
    }
}

// The type and the access that a call wants for one input.
export class Formal implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly owned: boolean;
    readonly lent: boolean;
    constructor(type: TypeId, access: PassingMode) {
        this.type = type;
        this.owned = access.owned();
        this.lent = !access.owned() && !access.mutable();
    }
}

// The signature of a machine operation is only its result type. Its target names the type of an input that it stores.
export function formalInput(reading: Reading, call: Call<Use, Invocation>, position: uint32): Formal | null {
    const signature = call.target.signature;
    if (is<CallSignature>(signature)) {
        const offset = signature.receiver && call.receiver !== null ? position + 1 : position;
        const input = reading.program.input(reading.program.at(signature.inputs, offset));
        return new Formal(input.type, input.content);
    }
    const machine: borrow<Target> = call.target.target;
    if (is<MachineTarget>(machine)) {
        const offset = call.receiver === null ? position : position + 1;
        const stored = machine.storedInput(reading.program.types, offset);
        return stored === null ? null : new Formal(stored, rowAt(call.inputs, position).mode);
    }
    const type = reading.program.types.parameterType(signature, position);
    return new Formal(type, reading.program.types.parameterAccess(signature, position));
}

// The arrow behind a callee whose every use is a direct call.
export function directCallee(reading: Reading, frame: Frame, call: Call<Use, Invocation>): ClosureId | null {
    const callee: borrow<Use | null> = call.callee;
    if (!is<Callable>(call.target.target) || callee === null) {
        return null;
    }
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(callee.expression).kind;
    return is<Read>(read) && is<BindingRef>(read.root) ? frame.arrow(read.root) : null;
}

// The captures of a direct arrow, which a call lends. A call of a `once` arrow takes them over as its own operand.
export function directCaptures(
    reading: Reading,
    frame: mut<Frame>,
    callee: Use,
    arrow: ClosureId,
): ExpressionId | null {
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(callee.expression).kind;
    if (!is<Read>(read) || !is<BindingRef>(read.root)) {
        throw new Error("A direct arrow without its name");
    }
    if (!is<MoveValue>(callee.access)) {
        return frame.local(read.root);
    }
    if (callee.save !== null) {
        adoptArrow(frame.link, arrow, frame.storage, callee.save.position);
    }
    return null;
}

function indexed(reading: Reading, use: Use): BindingRef | null {
    const place: borrow<Location | null> = use.place;
    if (place === null || is<CopyValue>(use.access) || is<MoveValue>(use.access)) {
        return null;
    }
    const root = place.root;
    if (!is<BindingRef>(root)) {
        return null;
    }
    if (hasIndex(place)) {
        return root;
    }
    // A local loan of an element stands for the element.
    const row = reading.body.binding(root);
    for (let i: uint32 = 0; i < rowCount(row.storage.support) && !row.mode.owned(); i += 1) {
        const backing: borrow<Location> = rowAt(row.storage.support, i).backing;
        if (is<BindingRef>(backing.root) && hasIndex(backing)) {
            return backing.root;
        }
    }
    return null;
}

function hasIndex(place: Location): boolean {
    for (let i: uint32 = 0; i < rowCount(place.path); i += 1) {
        if (is<SavedIndex>(rowAt(place.path, i))) {
            return true;
        }
    }
    return false;
}

// Mojo sees no difference between two elements of one list. All but the last are lent before the call without a tracked origin.
export function separateElements(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    args: mut<IdList<Expression>>,
): void {
    const offset: uint32 = call.receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < rowCount(call.inputs) && !frame.link.inDevice(); i += 1) {
        const input = rowAt(call.inputs, i);
        const root = indexed(reading, input);
        if (root === null || i + offset >= args.count()) {
            continue;
        }
        const given = args.at(i + offset);
        let shared = false;
        for (let j = i + 1; j < rowCount(call.inputs) && !shared; j += 1) {
            const other = indexed(reading, rowAt(call.inputs, j));
            shared =
                other !== null &&
                other.position === root.position &&
                (input.mode.mutable() || rowAt(call.inputs, j).mode.mutable());
        }
        const type = reading.body.expression(input.expression).type;
        const held = heldAs(frame.link, type, input.mode);
        if (shared && frame.link.tree.form(given).place.projection === null && !held.same(heldValue)) {
            const form = contentType(frame.link, type, input.mode);
            const pointer = holding(frame.link, given, held);
            const name = frame.link.tree.bindings.add(new Binding(null));
            frame.statement(new Variable(name, form, pointer));
            const lent = reference(frame.link.tree, name);
            args.replace(i + offset, exposed(frame.link, lent, held));
        }
    }
}

export function prepareCall(
    callee: ExpressionId | null,
    frame: mut<Frame>,
    expression: SelectedExpression,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId | null {
    const invocation: borrow<Invocation> = call.target;
    const target: borrow<Target> = invocation.target;
    const specialized: borrow<Forward | Submissions | null> = expression.kernel;
    if (is<MachineTarget>(target) || is<Device>(invocation.domain) || is<DispatchSlot>(target)) {
        return null;
    }
    if (is<Id<ExternalKey>>(target)) {
        prepareLibrary(frame, values, target, expression);
        return null;
    }
    if (specialized !== null && is<Forward>(specialized)) {
        const name = frame.link.host(specialized.number);
        return reference(frame.link.tree, name);
    }
    if (is<Id<InstanceKey>>(target)) {
        const built = frame.link.names.constructors.type(target);
        if (built !== null) {
            const type = valueType(frame.link, built);
            return typeValue(frame.link.tree, type);
        }
        const method = frame.link.names.methods.name(target);
        if (method !== null) {
            return member(frame.link.tree, values.at(0), method);
        }
        const binding = frame.link.instance(target);
        return reference(frame.link.tree, binding);
    }
    if (is<Id<ClosureKey>>(target)) {
        const binding = frame.link.closure(target);
        return reference(frame.link.tree, binding);
    }
    if (is<Callable>(target)) {
        if (callee === null) {
            throw new Error("Missing evaluated callable");
        }
        return callee;
    }
    throw new Error("Missing invocation adapter");
}

export function handoff(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    const callee: borrow<Use | null> = call.callee;
    const receiver: borrow<Use | null> = call.receiver;
    if (callee !== null) {
        activate(reading, frame, callee);
    }
    if (receiver !== null) {
        activate(reading, frame, receiver);
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        activate(reading, frame, rowAt(call.inputs, i));
    }
    complete(reading, frame, call.handoff);
}

export function invoke(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    prepared: PreparedCall,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation: borrow<Invocation> = call.target;
    const chosen: borrow<Target> = invocation.target;
    let result: ExpressionId | null = null;
    if (is<MachineTarget>(chosen)) {
        result = machineCall(frame, call, values, chosen, prepared.site);
    } else if (is<Device>(invocation.domain)) {
        result = deviceCall(frame, invocation, values, prepared);
    } else if (is<Id<ExternalKey>>(chosen)) {
        result = foreignCall(frame.link, frame.loop, chosen, values);
    } else {
        let args = new IdList<Expression>();
        const receiver: borrow<Use | null> = call.receiver;
        const localMethod = is<Id<InstanceKey>>(chosen) && frame.link.names.methods.name(chosen) !== null;
        const start: uint32 = receiver !== null || localMethod ? 1 : 0;
        if (is<Id<InstanceKey>>(chosen) && frame.link.names.constructors.type(chosen) !== null) {
            const number = frame.link.names.constructors.number(chosen);
            if (number !== 0) {
                args.append(whichConstructor(frame.link, number));
            }
        }
        const captured = prepared.direct ? prepared.callee : null;
        if (captured !== null) {
            args.append(holding(frame.link, captured, heldChange));
        }
        const slot = is<DispatchSlot>(chosen);
        if (slot && receiver !== null) {
            args.append(values.at(0));
        }
        const arrow = prepared.direct ? directCallee(reading, frame, call) : null;
        const looped =
            arrow === null
                ? invocation.requiresExecutor
                : frame.link.layout.looped(frame.link.layout.bodies.closure(arrow));
        if (looped) {
            const loop = frame.loop;
            if (loop === null) {
                throw new Error("Missing selected executor");
            }
            args.append(loop);
        }
        if (receiver !== null && !localMethod && !slot) {
            args.append(values.at(0));
        }
        for (let i = start; i < values.count(); i += 1) {
            args.append(values.at(i));
        }
        if (is<DispatchSlot>(chosen)) {
            result = viewCall(frame, invocation, args, chosen);
        } else {
            const target = prepared.target;
            if (target === null) {
                throw new Error("Direct call without a prepared callee");
            }
            const callable =
                is<Callable>(chosen) && !prepared.direct ? member(frame.link.tree, target, "call") : target;
            result = invokeNative(frame.link.tree, callable, args);
        }
    }
    return callResult(reading, frame, call.invoke, result, invocation.fails);
}

function activate(reading: Reading, frame: mut<Frame>, input: Use): void {
    const right: borrow<Activation | null> = input.activation;
    if (right !== null && !is<Immediate>(right)) {
        complete(reading, frame, input.handoff);
    }
}

export function callInput(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    input: Use,
    value: ExpressionId,
): ExpressionId {
    const target: borrow<Target> = call.target.target;
    if (is<Device>(call.target.domain) || is<MachineTarget>(target) || is<Id<ExternalKey>>(target)) {
        return value;
    }
    const receiver: borrow<Use | null> = call.receiver;
    if (
        receiver !== null &&
        receiver.expression.position === input.expression.position &&
        (is<DispatchSlot>(target) || (is<Id<InstanceKey>>(target) && frame.link.names.methods.name(target) !== null))
    ) {
        return value;
    }
    const type = reading.body.expression(input.expression).type;
    return cellInput(frame.link, type, input.mode) ? holding(frame.link, value, heldRead) : value;
}

// The fixed text that a device feature or a device failure names.
export function deviceText(reading: Reading, call: Call<Use, Invocation>): string | null {
    const target: borrow<Target> = call.target.target;
    if (!is<Device>(call.target.domain) || !is<Id<ExternalKey>>(target)) {
        return null;
    }
    const external = reading.program.external(target);
    const effect = external.rules.effects.device;
    const role = effect === null ? "" : (effect.role ?? "");
    if (role === "has" || role === "fail") {
        const last: uint32 = rowCount(call.inputs) - 1;
        const argument = rowAt(call.inputs, last);
        const child: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
            argument.expression,
        ).kind;
        if (!is<Literal>(child)) {
            throw new Error("Missing selected device literal");
        }
        const literal = reading.program.value(child.constant);
        if (!is<TextConstant>(literal)) {
            throw new Error("Device literal must be text");
        }
        return literal.value;
    }
    return null;
}
