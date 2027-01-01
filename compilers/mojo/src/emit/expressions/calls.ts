import { routineSubject } from "@program/targets/parameters/subject";
import { type Link } from "../frame/link.js";
import { runtimeCall } from "../adapters/apply.js";
import { runtimeLendany } from "../../runtime/catalog.js";
import { declaredUse } from "./declared.js";
import { parameterType } from "../types/parameters.js";
import { loanForm } from "../../layout/loan.js";
import { intrinsicRebind } from "../../tree/intrinsic.js";
import type { Tree } from "../../tree/tree.js";
import { received, sameTag, inspectOperand, deliverOperand, wholeOperand } from "./use.js";
import { fieldChoice } from "../values/fields.js";
import { copiedRead, deliveredType, earlier, readInput, readsOriginal, splitRead, deliveredRead } from "./places.js";
import { typedInput, convertRead } from "../values/union.js";
import { movedOut, followed } from "../slots/moved.js";
import type { Expression as SelectedExpression } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Cast, Literal, Read } from "@core/bodies/expressions";
import type { Call, ExpressionKind } from "@core/bodies/expressions";
import { BindingRef, ExpressionRef } from "@core/bodies/structure";
import { MachineTarget } from "@core/operations/machine";
import { TextConstant } from "@core/storage/constant";
import type { ClosureId, ClosureKey, ExternalKey, InstanceId, InstanceKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { Error, is } from "@platform/core";
import type { ImplicitlyCopyable, borrow, uint32, mut } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { Host, Device, Callable, DispatchSlot, Forward } from "@program/targets/control/bodies";
import type { Target, Submissions, Invocation } from "@program/targets/control/bodies";
import { Immediate, MoveValue, CopyValue, SavedIndex } from "@program/targets/control/events";
import type { Activation, Use, Suspension, Location } from "@program/targets/control/events";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { prepareLibrary } from "../adapters/library.js";
import { complete } from "../cleanup/entries.js";
import { adoptArrow } from "../frame/bindings.js";
import { member, reference, typeValue } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { exposed, heldAs, heldOf, heldRead, heldValue, holding, rebound } from "../frame/held.js";
import type { Reading } from "../frame/source.js";
import { infersOrigins, namesChange, parameterInput, textInput } from "../types/carried.js";
import {
    inferredArgument,
    inferredObject,
    cellInput,
    contentType,
    declaredType,
    directBody,
    inferredType,
    readFrom,
    spanArm,
    wholeInput,
} from "../types/typing.js";
import { temporary } from "../../tree/binding.js";
import { Member, Receiver, Specialize, type Expression, Reference, Load } from "../../tree/expression.js";
import { type Type, originRead, Associated } from "../../tree/type.js";
import { Variable } from "../../tree/statement.js";

// The type and the access that a call wants for one input.
class Formal implements ImplicitlyCopyable {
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
function formalInput(reading: Reading, call: Call<Use, Invocation>, position: uint32): Formal | null {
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

function guarded(frame: Frame, input: Use): boolean {
    const saved = input.save;
    return input.mode.owned() && saved !== null && frame.kept(saved);
}

// Only the location changes when the next argument unpacks an owner. Keep the earlier observation.
export function beforeArguments(
    reading: Reading,
    frame: mut<Frame>,
    start: uint32,
    call: Call<Use, Invocation>,
    items: mut<IdList<Expression>>,
): void {
    if (frame.written() === start) {
        return;
    }
    const receiver: borrow<Use | null> = call.receiver;
    for (let i = items.count(); i > 0; i -= 1) {
        const position = i - 1;
        const item = items.at(position);
        if (position === 0 && receiver !== null) {
            const place = splitRead(reading, frame, receiver);
            const ready =
                place === null
                    ? earlier(reading, frame, start, receiver, item)
                    : callInput(reading, frame, call, receiver, place);
            items.replace(position, ready);
        } else {
            const index = receiver === null ? position : position - 1;
            const input = rowAt(call.inputs, index);
            const place = splitRead(reading, frame, input);
            const ready =
                place === null
                    ? earlier(reading, frame, start, input, item)
                    : argumentValue(reading, frame, call, index, place);
            items.replace(position, ready);
        }
    }
}

// A guarded take cannot precede a call that could abandon the value before handoff.
export function beforeHandoff(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    position: uint32,
    value: ExpressionId,
): ExpressionId {
    const input = rowAt(call.inputs, position);
    if (input.save !== null || !input.mode.owned() || followed(frame.link.tree, value)) {
        return value;
    }
    const receiver: borrow<Use | null> = call.receiver;
    let pending = receiver !== null && guarded(frame, receiver);
    for (let i: uint32 = 0; i < position && !pending; i += 1) {
        pending = guarded(frame, rowAt(call.inputs, i));
    }
    if (!pending) {
        return value;
    }
    const prepared = frame.temporary(value, false);
    return movedOut(frame.link, deliveredType(reading, input), prepared);
}

function takesWhole(frame: Frame, call: Call<Use, Invocation>, position: uint32, type: TypeId): boolean {
    const body = directBody(frame.link, call.target);
    if (body === null) {
        return false;
    }
    const index = call.receiver === null ? position : position + 1;
    return wholeInput(frame.link, type, body, index);
}

export function argumentDemand(reading: Reading, frame: Frame, call: Call<Use, Invocation>, position: uint32): uint32 {
    const input = rowAt(call.inputs, position);
    if (input.sourceUnchanged || input.save !== null) {
        const formal = formalInput(reading, call, position);
        if (formal !== null && formal.lent && takesWhole(frame, call, position, formal.type)) {
            return wholeOperand;
        }
    }
    return deliverOperand;
}

export function readDestination(
    reading: Reading,
    frame: Frame,
    call: Call<Use, Invocation>,
    position: uint32,
): TypeId | null {
    const input = rowAt(call.inputs, position);
    const node = reading.body.expression(input.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    if (!is<Cast<Use>>(kind) || !sameTag(reading, frame, input, kind)) {
        return null;
    }
    const formal = formalInput(reading, call, position);
    if (
        formal === null ||
        !formal.lent ||
        formal.type.same(node.type) ||
        !fieldChoice(frame.link, formal.type) ||
        takesWhole(frame, call, position, formal.type)
    ) {
        return null;
    }
    return formal.type;
}

export function deliverRead(
    reading: Reading,
    frame: mut<Frame>,
    input: Use,
    to: TypeId,
    given: ExpressionId,
): ExpressionId {
    const node = reading.body.expression(input.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = node.kind;
    if (!is<Cast<Use>>(kind)) {
        throw new Error("Missing narrowed union input");
    }
    const loan = readInput(reading, frame, kind.value, given);
    complete(reading, frame, kind.value.handoff);
    const observed = received(reading, frame, input, loan, inspectOperand);
    const source = deliveredType(reading, kind.value);
    return convertRead(frame, source, node.type, to, observed);
}

function receivesSpan(frame: Frame, call: Call<Use, Invocation>, position: uint32): boolean {
    const number = directBody(frame.link, call.target);
    if (number === null) {
        return false;
    }
    const body = frame.link.layout.selected.body(number, new Host());
    if (position >= rowCount(body.signature.parameters)) {
        return false;
    }
    const input = rowAt(body.signature.parameters, position);
    return textInput(frame.link, body, input) || parameterInput(frame.link, body, input);
}

// Whether the callee shows a value of a parameter here. A text and a number go in as they are, an object as its loan.
function receivesLoan(frame: Frame, call: Call<Use, Invocation>, position: uint32): boolean {
    const number = directBody(frame.link, call.target);
    if (number === null) {
        return false;
    }
    if (chooserOf(frame, call.target.target, calledSource(frame, call)) !== null) {
        return true;
    }
    const body = frame.link.layout.selected.body(number, new Host());
    return (
        position < rowCount(body.signature.parameters) &&
        parameterInput(frame.link, body, rowAt(body.signature.parameters, position))
    );
}

function lentArgument(reading: Reading, frame: mut<Frame>, input: Use, value: ExpressionId): ExpressionId {
    const type = deliveredType(reading, input);
    const declared = declaredUse(reading, frame, input);
    if (parameterType(frame.link, declared)) {
        const held = heldOf(frame.link, declared, type, input.mode);
        return holding(frame.link, value, held);
    }
    const whole = loanForm(frame.link.program, type, false).whole;
    return whole || spanArm(frame.link, type) ? value : runtimeCall(frame.link, runtimeLendany, value);
}

export function argumentValue(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    position: uint32,
    given: ExpressionId,
): ExpressionId {
    const input = rowAt(call.inputs, position);
    const formal = formalInput(reading, call, position);
    if (receivesLoan(frame, call, position)) {
        return lentArgument(reading, frame, input, given);
    }
    const actual = deliveredType(reading, input);
    const widening =
        formal !== null && formal.lent && !actual.same(formal.type) && !takesWhole(frame, call, position, formal.type);
    const value =
        frame.link.tree.form(given).textSpan && !widening && !receivesSpan(frame, call, position)
            ? copiedRead(reading, frame, actual, given, false)
            : given;
    if (formal === null) {
        return callInput(reading, frame, call, input, value);
    }
    if (formal.lent && takesWhole(frame, call, position, formal.type)) {
        const payload =
            !actual.same(formal.type) && readsOriginal(reading, frame, input)
                ? copiedRead(reading, frame, actual, value, false)
                : value;
        return typedInput(frame, actual, formal.type, true, payload);
    }
    const operand = formal.lent ? readInput(reading, frame, input, value) : value;
    const delivered = typedInput(frame, actual, formal.type, formal.owned, operand);
    return actual.same(formal.type) ? callInput(reading, frame, call, input, delivered) : delivered;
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
    const place: borrow<Location | null> = reading.body.place(use);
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
            const name = frame.link.tree.bindings.add(temporary("pointer", 1));
            frame.statement(new Variable(name, form, pointer));
            const lent = reference(frame.link.tree, name);
            args.replace(i + offset, exposed(frame.link, lent, held));
        }
    }
}

// The type of the new object as the caller writes it, with the type variables of the caller.
export function declaredOwner(frame: Frame, call: Call<Use, Invocation>): TypeId | null {
    const source = calledSource(frame, call);
    return source === null ? null : source.owner;
}

// The callee as the declaration of the caller names it.
function calledSource(frame: Frame, call: Call<Use, Invocation>): InstanceKey | null {
    const caller = frame.body.id;
    const node = call.invoke.node;
    return frame.link.variables === null || !is<Id<InstanceKey>>(caller) || !is<ExpressionRef>(node)
        ? null
        : frame.link.names.families.source.call(caller, node);
}

// Whether an input names the parameter, so that Mojo finds the argument from it.
function shownBy(link: Link, target: InstanceId, position: uint32): boolean {
    const body = link.layout.selected.body(link.layout.bodies.instance(target), new Host());
    const subject = routineSubject(link.program, link.layout.selected, target);
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const declared = body.binding(rowAt(body.signature.parameters, i)).declared;
        if (declared !== null && subject.names(link.program, declared, position)) {
            return true;
        }
    }
    // The receiver names every parameter of its class.
    return body.signature.receiver !== null && position < subject.offset;
}

// find[Self.K, Self.V], with the arguments as the caller writes them.
export function calledRoutine(link: mut<Link>, target: InstanceId, source: InstanceKey | null): ExpressionId {
    const binding = link.instance(target);
    if (link.names.families.routine(target)) {
        const key = link.program.instance(target).application;
        let argumentsList = new IdList<Type>();
        const owner = key.owner;
        if (owner !== null) {
            const declared = source === null ? null : source.owner;
            for (let i: uint32 = 0; i < link.program.types.argumentCount(owner); i += 1) {
                if (link.names.families.variable(owner, target, i) === null) {
                    continue;
                }
                const open = declared === null ? null : link.program.types.argument(declared, i);
                const actual = link.program.types.argument(owner, i);
                const type = declaredType(link, open, actual);
                argumentsList.append(shownBy(link, target, i) ? inferredArgument(link, type) : type);
            }
        }
        const offset: uint32 = owner === null ? 0 : link.program.types.argumentCount(owner);
        for (let i: uint32 = 0; i < key.actuals.count; i += 1) {
            if (link.names.families.variable(owner, target, offset + i) === null) {
                continue;
            }
            const open = source === null ? null : link.program.types.argument(source.actuals, i);
            const actual = link.program.at(key.actuals, i);
            const type = declaredType(link, open, actual);
            argumentsList.append(shownBy(link, target, offset + i) ? inferredArgument(link, type) : type);
        }
        const run = link.tree.types.run(argumentsList);
        return link.tree.addExpression(new Specialize(binding, run));
    }
    return reference(link.tree, binding);
}

// The argument of a call in a body with parameters, if the callee has one body for each type: hash[Self.K]
function chooserOf(frame: Frame, target: Target, source: InstanceKey | null): TypeId | null {
    if (source === null || !is<Id<InstanceKey>>(target) || !frame.link.names.families.chosen(target)) {
        return null;
    }
    const argument = frame.link.program.types.argument(source.actuals, 0);
    return parameterType(frame.link, argument) ? argument : null;
}

function choosing(link: mut<Link>, target: InstanceId, argument: TypeId): ExpressionId {
    const actual = link.program.at(link.program.instance(target).application.actuals, 0);
    const type = declaredType(link, argument, actual);
    const first = link.names.families.template(target);
    const binding = link.chooser(first);
    let inputs = new IdList<Type>();
    inputs.append(type);
    const run = link.tree.types.run(inputs);
    return link.tree.addExpression(new Specialize(binding, run));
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
        const caller = frame.body.id;
        const id = call.invoke.node;
        const source =
            frame.link.variables !== null && is<Id<InstanceKey>>(caller) && is<ExpressionRef>(id)
                ? frame.link.names.families.source.call(caller, id)
                : null;
        if (built !== null) {
            const owner = source === null ? null : source.owner;
            const type = infersOrigins(frame.link, target)
                ? inferredType(frame.link, owner, built)
                : declaredType(frame.link, owner, built);
            const object = inferredObject(frame.link, type);
            return typeValue(frame.link.tree, object);
        }
        const method = frame.link.names.methods.name(target);
        if (method !== null) {
            return member(frame.link.tree, values.at(0), method);
        }
        const chosen = chooserOf(frame, target, source);
        return chosen !== null ? choosing(frame.link, target, chosen) : calledRoutine(frame.link, target, source);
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
    if (cellInput(frame.link, type, input.mode)) {
        return holding(frame.link, value, heldRead);
    }
    return input.mode.owned() ? value : changedPart(reading, frame, input, type, value);
}

// Inside a struct, a part of `self` and of an input that a constructor stores has the origins of the struct. A function
// takes an object with several loans for change with the erased origin.
function changedPart(reading: Reading, frame: mut<Frame>, input: Use, type: TypeId, value: ExpressionId): ExpressionId {
    if (!frame.link.layout.erasesChanges(type)) {
        return value;
    }
    const read = ownOrigin(frame, input, value);
    if (read === null) {
        return value;
    }
    const id = input.expression;
    const caller = frame.body.id;
    const source =
        frame.link.variables !== null && is<Id<InstanceKey>>(caller)
            ? frame.link.names.families.source.expression(caller, id)
            : null;
    // A union goes on as the view that the object holds.
    const view = loanForm(frame.link.program, type, false).whole && deliveredRead(reading, frame, input);
    const closed = view ? contentType(frame.link, type, input.mode) : declaredType(frame.link, source, type);
    const form = readFrom(frame.link, closed, read, null);
    return rebound(frame.link, intrinsicRebind, form, value);
}

// The origin for reading of a place whose type names an origin of the struct. Null for every other place.
function ownOrigin(frame: mut<Frame>, input: Use, value: ExpressionId): Id<Type> | null {
    const root = rootOf(frame.link.tree, value);
    if (is<Receiver>(root)) {
        return frame.link.plain(originRead);
    }
    const place: borrow<Location | null> = frame.body.place(input);
    if (!is<Reference>(root) || place === null || !is<BindingRef>(place.root)) {
        return null;
    }
    if (!namesChange(frame.link, frame.body, place.root)) {
        return null;
    }
    const owner = frame.link.plain(root.binding);
    return frame.link.plain(new Associated(owner, originRead.name));
}

function rootOf(tree: Tree, value: ExpressionId): Expression {
    const row = tree.expressions.at(value);
    if (is<Member>(row)) {
        return rootOf(tree, row.value);
    }
    return is<Load>(row) ? rootOf(tree, row.pointer) : row;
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
