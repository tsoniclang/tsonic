import { Variable as TypeVariable } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import { callTypes, ownerTypes } from "../types/generic.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Literal as NativeLiteral } from "../../tree/literal.js";
import { Call, Literal, Read } from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { BindingRef, ExpressionRef } from "@core/bodies/structure";
import { MachineTarget } from "@core/operations/machine";
import type { ClosureId, ClosureKey, ExternalKey, InstanceKey } from "@core/storage/key";
import type { CallSignature } from "@core/storage/signature";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32, ImplicitlyCopyable } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Callable, DispatchSlot, Task } from "@program/targets/control/bodies";
import type { Invocation, Target as SharedTarget } from "@program/targets/control/bodies";
import {
    CopyValue,
    Deferred,
    Immediate,
    Lend,
    MoveValue,
    Simultaneous,
    SavedIndex,
} from "@program/targets/control/events";
import type { Activation, Suspension, Use, Location } from "@program/targets/control/events";
import type { Selection } from "@program/targets/control/select";
import type { PassingMode } from "@types/rows/type-rows";
import { kindUnion, kindVoid } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { proceed } from "../cleanup/entries.js";
import { borrowPlace, readsUnion, sharedReference } from "./places.js";
import { separate } from "./separate.js";
import { eventAt } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { jobAt } from "../operations/job.js";
import { machineCall } from "../operations/machine.js";
import { Forms } from "../types/typing.js";
import { stable } from "../values/constant.js";
import { deliverUnion, storedView, wholeArgument } from "../values/union.js";
import { callerArgument, externalExecutor } from "../../layout/driver.js";
import { concat } from "../../platform/format.js";
import { externalName, requirementName } from "../../selection/names.js";
import {
    Address,
    Builtin,
    Cloned,
    Dispatch,
    Field,
    Global,
    Indirect,
    Invoke,
    Load,
    Method,
    Variable,
    Chosen,
    IfValue,
    Optional,
    TailValue,
} from "../../tree/expression.js";
import type { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import type { Run } from "../../tree/run.js";
import { Hold, Store } from "../../tree/statement.js";
import { ArrowForm } from "../../tree/type.js";

// Only plain Rust places can be observed at the call without running work.
function directBase(frame: Frame, value: ExpressionId, changing: boolean): Id<Binding> | Global | null {
    const row = frame.tree.expressionAt(value);
    if (is<Address>(row)) {
        return directBase(frame, row.place, changing);
    }
    if (is<Load>(row) && (row.safe || frame.tree.isReference(row.pointer))) {
        return directBase(frame, row.pointer, changing);
    }
    if (is<Field>(row) && row.storage === "direct") {
        return directBase(frame, row.object, changing);
    }
    if (is<Global>(row) && !row.lazy && !changing) {
        return row;
    }
    if (!is<Variable>(row) || row.take || (!changing && row.write) || frame.tree.mixed(row.name)) {
        return null;
    }
    const slot = frame.tree.bindings.at(row.name);
    return slot.manual || slot.capture !== null || slot.redirected || slot.parts !== null ? null : row.name;
}

// Shared excludes mutation of a live selected loan. Rust can see
// disjointness directly for sibling fields, including behind a reborrow.
function fieldRoot(tree: Tree, id: ExpressionId): ExpressionId {
    const row = tree.expressionAt(id);
    if (is<Address>(row)) {
        return fieldRoot(tree, row.place);
    }
    if (is<Load>(row) && row.safe) {
        return fieldRoot(tree, row.pointer);
    }
    return id;
}
function disjoint(tree: Tree, a: ExpressionId, b: ExpressionId): boolean {
    const x = tree.expressionAt(fieldRoot(tree, a));
    const y = tree.expressionAt(fieldRoot(tree, b));
    if (!is<Field>(x) || !is<Field>(y) || x.storage !== "direct" || y.storage !== "direct") {
        return false;
    }
    const left = tree.expressionAt(fieldRoot(tree, x.object));
    const right = tree.expressionAt(fieldRoot(tree, y.object));
    if (is<Variable>(left) && is<Variable>(right) && left.name.same(right.name)) {
        return x.name !== y.name;
    }
    return disjoint(tree, x.object, y.object);
}

// Earlier deferred operands take their references at handoff. In Rust the
// first such reference can prevent reading the place for a later argument.
export function directInput(
    frame: Frame,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    use: Use,
    value: ExpressionId,
): boolean {
    const stableAddress =
        is<MoveValue>(use.access) &&
        use.sourceUnchanged &&
        ((use.mode.read() && is<Address>(frame.tree.expressionAt(value))) || (use.last && !use.mode.mutable()));
    if ((!stableAddress && !is<CopyValue | Lend>(use.access)) || use.convert !== null || use.separated !== null) {
        return false;
    }
    const changing = use.mode.mutable();
    if (changing && (!is<Lend>(use.access) || !is<Immediate>(use.activation) || use.place === null)) {
        return false;
    }
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    const argument = frame.tree.expressionAt(value);
    const place =
        is<Cloned>(argument) &&
        is<CopyValue>(use.access) &&
        !changing &&
        values.count() + 1 === rowCount(call.inputs) + offset
            ? argument.value
            : value;
    return independent(frame, call, values, values.count(), place);
}

function independent(
    frame: Frame,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    before: uint32,
    place: ExpressionId,
): boolean {
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    const input: borrow<Use> = receiver !== null && before === 0 ? receiver : rowAt(call.inputs, before - offset);
    const base = directBase(frame, place, input.mode.mutable());
    if (base === null) {
        return false;
    }
    if (is<Global>(base)) {
        return true;
    }
    for (let i: uint32 = 0; i < before; i += 1) {
        const prior: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        if (is<Deferred>(prior.activation)) {
            const other = directBase(frame, values.at(i), prior.mode.mutable());
            if (
                other === null ||
                (!is<Global>(other) && base.same(other) && !disjoint(frame.tree, place, values.at(i)))
            ) {
                return false;
            }
        }
    }
    return true;
}

// A union has no pointer form, so its read input still names the place of the
// owner here. Holding it takes the address. The view of its arm follows at the handoff.
export function heldInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const source = frame.tree.expressionAt(value);
    if (is<Variable>(source) && frame.lentChange(page, source.name) && !use.mode.owned()) {
        const place = frame.tree.dereference(value);
        return borrowPlace(frame, page, use, place, true);
    }
    const lent = is<Lend>(use.access)
        ? use.mode.read() && use.place !== null
        : is<CopyValue>(use.access) || use.sourceUnchanged;
    const type = page.body.expression(use.expression).type;
    const union = is<Lend>(use.access) ? page.program.types.kind(type).same(kindUnion) : readsUnion(page, use);
    if (!lent || !union || storedView(frame, page, use)) {
        return value;
    }
    return borrowPlace(frame, page, use, value, true);
}

// A changing loan of an element at a constant position. Selecting it has no effect, so the call itself can form it
// together with the loan of another element.
export function constantElement(page: Source, use: Use): boolean {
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

// A result can lend out of this argument and outlive the statement. A literal then needs a lasting home.
function literalHome(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(use.expression).kind;
    return is<Literal>(kind) ? stable(frame.tree, new Forms(page.program, page.layout), kind.constant) : null;
}

// Only the adjacent suffix can move into this call. Walk it backwards
// without changing the order of the arguments themselves.
function transferInputs(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    for (let count = values.count(); count > offset; count -= 1) {
        const index = count - 1;
        const use = rowAt(call.inputs, index - offset);
        const argument = frame.tree.expressionAt(values.at(index));
        if (!is<Variable>(argument) || argument.take || argument.write || use.mode.mutable()) {
            return;
        }
        const name = argument.name;
        const held = frame.held(name);
        if (held === null || frame.tree.reads(name) !== 1 || !simpleTransfer(frame, page, use, name, held)) {
            return;
        }
        if (!independent(frame, call, values, index, held)) {
            return;
        }
        const direct = frame.unhold(name, true);
        if (direct === null) {
            throw new Error("Missing adjacent Rust input");
        }
        values.replace(index, direct);
    }
}

function simpleTransfer(frame: Frame, page: Source, use: Use, name: Id<Binding>, held: ExpressionId): boolean {
    if (use.separated !== null || use.convert !== null || frame.tree.mixed(name)) {
        return false;
    }
    const value = frame.tree.expressionAt(held);
    if (is<Address>(value) && (value.mutable || !use.mode.read())) {
        return false;
    }
    const place = is<Address>(value) ? frame.tree.expressionAt(value.place) : value;
    if (!is<Variable>(place) || place.write || place.take || frame.lentChange(page, place.name)) {
        return false;
    }
    const saved = use.save;
    if (saved === null) {
        const origin = frame.origins.get(name.position);
        return origin !== null && origin.position === use.expression.position;
    }
    const storage = rowAt(frame.storage, saved.position);
    if (storage.explicitEnd || storage.guardedLoan || !frame.name(saved).same(name)) {
        return false;
    }
    const row = page.body.binding(saved);
    return (
        !row.mutable &&
        !row.mode.mutable() &&
        row.type.same(page.body.expression(use.expression).type) &&
        !row.storage.escapes &&
        !row.storage.suspended &&
        !row.storage.captured &&
        !row.storage.conditional &&
        !row.storage.requiresBacking &&
        !page.layout.families.groups.storedLoan(row.storage) &&
        !row.storage.addressRequired
    );
}

export function prepareInput(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    position: uint32,
    use: Use,
): void {
    const target: borrow<SharedTarget> = call.target.target;
    if (!is<Id<InstanceKey>>(target) || !use.mode.read()) {
        return;
    }
    const saved = use.save;
    if (saved !== null && page.body.binding(saved).mode.owned()) {
        return;
    }
    const inputs = page.program.instance(target).signature.inputs;
    const formal = page.program.input(page.program.at(inputs, position));
    if (page.layout.wholeInput(target, position, formal.type)) {
        frame.wholeInputs.insert(use.expression.position, 0, 1);
    }
}

// A formal &mut T supplies the reborrow. A by-value T may move the
// reference even if the actual type happens to be a reference.
function directReference(frame: Frame, value: ExpressionId, changing: boolean): ExpressionId {
    const address = frame.tree.expressionAt(value);
    if (!is<Address>(address) || !address.reference || address.mutable !== changing) {
        return value;
    }
    const source = frame.tree.expressionAt(address.place);
    if (!is<Load>(source) || !frame.tree.isReference(source.pointer)) {
        return value;
    }
    if (changing || !source.safe) {
        const root = frame.tree.expressionAt(source.pointer);
        if (!is<Variable>(root) || root.take) {
            return value;
        }
    }
    return source.pointer;
}

// A saved copy may already be the widened parameter. Its home, not
// the pre-conversion source, determines what needs an address.
function formalInput(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    delivered: ExpressionId,
    mode: PassingMode,
): ExpressionId {
    if (mode.read()) {
        const direct = frame.tree.expressionAt(delivered);
        const native = is<Load>(direct) && frame.tree.isReference(direct.pointer) ? direct.pointer : delivered;
        return frame.tree.isReference(native) ? native : borrowPlace(frame, page, use, native, true);
    }
    return frame.tree.isReference(delivered) ? frame.tree.dereference(delivered) : delivered;
}

export function handoff(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    separate(frame, page, eventAt(page.body, call.handoff), null);
    separate(frame, page, eventAt(page.body, call.invoke), null);
    transferInputs(frame, page, call, values);
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    const signature: borrow<CallSignature | TypeId> = call.target.signature;
    const lends = is<Id<TypeRow>>(signature)
        ? is<Callable>(call.target.target) && page.program.types.resultBinding(signature).count() !== 0
        : !signature.content.owned();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const use: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        const deferred = is<Lend>(use.access) && !is<Immediate>(use.activation);
        if (deferred) {
            const value = values.at(i);
            const type = page.body.expression(use.expression).type;
            if (page.layout.pointer(type, use.mode) && !frame.tree.isReference(value)) {
                values.replace(i, borrowPlace(frame, page, use, value, false));
            }
        }
        let wanted: TypeId | null = null;
        let address = false;
        let changing = false;
        if (is<Id<TypeRow>>(signature)) {
            if (
                is<Callable>(call.target.target) &&
                i >= offset &&
                i - offset < page.program.types.parameterCount(signature)
            ) {
                wanted = page.program.types.parameterType(signature, i - offset);
                address = page.layout.pointer(wanted, page.program.types.parameterAccess(signature, i - offset));
            } else if (is<MachineTarget>(call.target.target)) {
                wanted = call.target.target.storedInput(page.program.types, i);
            }
        } else {
            const input = page.program.input(page.program.at(signature.inputs, i));
            wanted = input.type;
            address = page.layout.pointer(input.type, input.content);
            changing = input.content.mutable() && !lends && page.program.types.binding(signature.origins).count() === 0;
        }
        const worker = call.target.scopedWorker;
        let operand = values.at(i);
        if (worker !== null && i >= offset) {
            const inputs = page.program.instance(worker).signature.inputs;
            const parameter = page.program.input(page.program.at(inputs, i - offset));
            operand = deliverUnion(frame, page, use, operand, parameter.type);
        }
        const job = i < offset ? null : jobAt(frame, page, call, i - offset, operand);
        if (job !== null) {
            values.replace(i, job);
        } else if (
            wanted !== null &&
            is<Id<InstanceKey>>(call.target.target) &&
            page.layout.wholeInput(call.target.target, i, wanted)
        ) {
            const supplied = values.at(i);
            values.replace(i, wholeArgument(frame, page, use, supplied, wanted));
        } else if (wanted !== null) {
            const supplied = values.at(i);
            const home = address && lends ? literalHome(frame, page, use) : null;
            const target: borrow<SharedTarget> = call.target.target;
            const mode = is<Id<InstanceKey>>(target) ? page.layout.inputMode(target, i) : null;
            const converted = home ?? deliverUnion(frame, page, use, supplied, wanted);
            const direct =
                is<Id<InstanceKey>>(target) &&
                address &&
                !deferred &&
                use.save === null &&
                converted.same(supplied) &&
                page.body.expression(use.expression).type.same(wanted) &&
                (use.mode.read()
                    ? mode === null || mode.read()
                    : use.mode.mutable() &&
                      changing &&
                      mode === null &&
                      is<Lend>(use.access) &&
                      is<Immediate>(use.activation) &&
                      use.convert === null &&
                      use.separated === null &&
                      jointGrant(page, use) === null);
            const delivered = direct ? directReference(frame, converted, use.mode.mutable()) : converted;
            // The arm out of a lent union is a place, also when the union was lent.
            const selects =
                converted.position !== supplied.position && !page.program.types.kind(wanted).same(kindUnion);
            if (mode !== null) {
                values.replace(i, formalInput(frame, page, use, delivered, mode));
            } else if (address && (selects || !is<Lend>(use.access)) && !frame.tree.isReference(delivered)) {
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
    finishInputs(frame, page, call, values, lends);
}

function finishInputs(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
    lends: boolean,
): void {
    const receiver: borrow<Use | null> = call.receiver;
    const signature: borrow<CallSignature | TypeId> = call.target.signature;
    const destination: borrow<SharedTarget> = call.target.target;
    if (
        is<Id<InstanceKey>>(destination) &&
        !is<Id<TypeRow>>(signature) &&
        !lends &&
        !page.layout.carriesLoan(signature.result) &&
        call.bounds === null &&
        call.callee === null
    ) {
        const offset: uint32 = receiver === null ? 0 : 1;
        const limit = transferablePrefix(frame, page, call, values);
        for (let count = limit; count > 0; count -= 1) {
            const i = count - 1;
            const use: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
            if (use.save === null) {
                continue;
            }
            const argument = values.at(i);
            const optional = optionalInput(frame, page, use, argument);
            const direct = optional.same(argument) ? adjacentInput(frame, page, use, argument) : optional;
            values.replace(i, direct);
        }
    }
    const needsCaller = is<Id<ExternalKey>>(destination)
        ? externalExecutor(page.program, page.layout.selection, destination)
        : call.target.requiresExecutor;
    if (needsCaller) {
        const owns = taskBody(frame, page, call) !== null;
        callerArgument(frame.tree, values, owns);
    }
}

// After removal, evaluation of the initializer follows these operands in Rust.
// Only a stable shared place or literal can precede a delayed call.
function transferablePrefix(
    frame: Frame,
    page: Source,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
): uint32 {
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const prior: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        if (
            prior.mode.mutable() ||
            (prior.mode.owned() && !page.program.copies(page.body.expression(prior.expression).type)) ||
            jointGrant(page, prior) !== null ||
            is<Deferred>(prior.activation)
        ) {
            return i + 1;
        }
        const id = values.at(i);
        if (directBase(frame, id, false) === null && !is<NativeLiteral>(frame.tree.expressionAt(id))) {
            return i + 1;
        }
    }
    return values.count();
}

// Keep a payload borrow in the call. An owned temporary lives through
// the statement. Its referent cannot be returned by this invocation.
function optionalInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const saved = use.save;
    if (
        saved === null ||
        !use.mode.read() ||
        use.separated !== null ||
        jointGrant(page, use) !== null ||
        is<Deferred>(use.activation)
    ) {
        return value;
    }
    const argument = frame.tree.expressionAt(value);
    const view = is<Method>(argument) && argument.name === "as_ref";
    const supplied = is<Method>(argument) && view ? argument.value : is<Optional>(argument) ? argument.value : null;
    if (supplied === null) {
        return value;
    }
    const row = page.body.binding(saved);
    const storage = rowAt(frame.storage, saved.position);
    const item = frame.tree.expressionAt(supplied);
    const source = is<Address>(item) ? frame.tree.expressionAt(item.place) : item;
    if (
        !is<Variable>(source) ||
        !source.name.same(frame.name(saved)) ||
        source.write ||
        source.take ||
        frame.tree.mixed(source.name) ||
        frame.tree.reads(source.name) !== 1 ||
        storage.explicitEnd ||
        storage.guardedLoan ||
        row.mutable ||
        row.storage.captured ||
        row.storage.suspended ||
        row.storage.escapes ||
        row.storage.requiresBacking ||
        frame.lentArm(saved)
    ) {
        return value;
    }
    const held = frame.held(source.name);
    if (held === null) {
        return value;
    }
    const inner = frame.tree.expressionAt(held);
    if (is<Address>(item)) {
        const origin = page.body.expression(use.expression);
        if (
            view ||
            item.mutable ||
            !item.reference ||
            !row.mode.owned() ||
            !row.type.same(origin.type) ||
            !is<Call<Use, Invocation>>(origin.kind) ||
            page.layout.ends(row.type) ||
            page.layout.carriesLoan(row.type) ||
            page.layout.families.groups.storedLoan(row.storage)
        ) {
            return value;
        }
        const input = frame.unhold(source.name, true);
        if (input === null) {
            return value;
        }
        const reference = sharedReference(frame, input);
        return frame.expression(new Optional(reference));
    }
    if (view) {
        if (
            !is<Optional>(inner) ||
            inner.payload !== null ||
            !row.mode.owned() ||
            page.layout.ends(row.type) ||
            page.layout.carriesLoan(row.type)
        ) {
            return value;
        }
        const payload = inner.value;
        if (payload !== null && frame.tree.isReference(payload)) {
            return value;
        }
        if (frame.unhold(source.name, true) === null) {
            return value;
        }
        const reference = payload === null ? null : sharedReference(frame, payload);
        return frame.expression(new Optional(reference));
    }
    if (
        is<Optional>(argument) &&
        argument.payload === null &&
        is<Address>(inner) &&
        !inner.mutable &&
        inner.reference &&
        directBase(frame, inner.place, false) !== null
    ) {
        const input = frame.unhold(source.name, true);
        if (input !== null) {
            return frame.expression(new Optional(input));
        }
    }
    return value;
}

// The only consumer takes the value here. Never cross a statement or
// borrow a temporary beyond this Rust expression.
export function adjacentInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const saved = use.save;
    if (
        saved === null ||
        use.convert !== null ||
        use.separated !== null ||
        use.mode.mutable() ||
        jointGrant(page, use) !== null ||
        rowAt(frame.storage, saved.position).explicitEnd ||
        rowAt(frame.storage, saved.position).guardedLoan
    ) {
        return value;
    }
    const row = page.body.binding(saved);
    if (
        row.mutable ||
        row.storage.escapes ||
        row.storage.suspended ||
        row.storage.captured ||
        frame.lentArm(saved) ||
        row.storage.requiresBacking ||
        page.layout.families.groups.storedLoan(row.storage)
    ) {
        return value;
    }
    const argument = frame.tree.expressionAt(value);
    const source = is<Address>(argument) ? frame.tree.expressionAt(argument.place) : argument;
    if (
        !is<Variable>(source) ||
        !source.name.same(frame.name(saved)) ||
        source.write ||
        frame.tree.mixed(source.name) ||
        frame.tree.reads(source.name) !== 1
    ) {
        return value;
    }
    const origin = page.body.expression(use.expression);
    const call =
        row.mode.owned() &&
        row.type.same(origin.type) &&
        !page.layout.ends(row.type) &&
        !page.layout.carriesLoan(row.type) &&
        is<Call<Use, Invocation>>(origin.kind);
    if (row.storage.conditional && !call) {
        return value;
    }
    if (is<Address>(argument)) {
        if (argument.mutable || !call) {
            return value;
        }
        const input = frame.unhold(source.name, true);
        return input === null ? value : borrowPlace(frame, page, use, input, argument.reference);
    }
    if (
        (call || (is<CopyValue | Lend>(use.access) && page.program.types.kind(row.type).numeric())) &&
        !row.storage.addressRequired &&
        !frame.tree.isReference(value)
    ) {
        return frame.unhold(source.name, true) ?? value;
    }
    return value;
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
    const called = application(frame, page, call, target, values);
    if (called === null) {
        return null;
    }
    return consumedInputs(frame, page, call, called);
}

// At a control join Rust may still see the original loan through the
// optional slot. Assign its vacancy after the input has left the call.
// Keep the result untouched, so failure and success take the same path.
function consumedInputs(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    result: ExpressionId,
): ExpressionId {
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    let saved: ExpressionId | null = null;
    for (let i: uint32 = 0; i < rowCount(call.inputs) + offset; i += 1) {
        const input: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        if (!is<MoveValue>(input.access)) {
            continue;
        }
        const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(input.expression).kind;
        const root = is<Read>(read) ? read.root : null;
        if (
            !is<BindingRef>(root) ||
            !rowAt(frame.storage, root.position).guardedLoan ||
            !frame.separated.enclosing(frame.name(root))
        ) {
            continue;
        }
        if (saved === null) {
            const name = frame.fresh();
            frame.begin();
            frame.statement(new Hold(name, result));
            saved = frame.tree.read(name);
        }
        const slot = frame.local(root);
        const vacant = frame.expression(new Optional(null));
        frame.statement(new Store(slot, vacant));
    }
    if (saved === null) {
        return result;
    }
    const prefix = frame.end();
    return frame.expression(new TailValue(prefix, saved));
}

function application(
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
        const action = new CallForm(form, form.plain ? null : fails);
        result = form.readMethod(destination.exclusive)
            ? indirectCall(frame, target, args, action, true)
            : throughValue(frame, page, target, args, action);
    } else if (is<DispatchSlot>(destination)) {
        const receiver: borrow<Use | null> = call.receiver;
        if (receiver === null) {
            throw new Error("Missing Rust dispatch receiver");
        }
        const type = page.body.expression(receiver.expression).type;
        const key = page.program.requirementAt(type, destination.position);
        const plain = page.layout.plainMethod(page.program, key);
        result = frame.expression(
            new Dispatch(requirementName(page.program.requirement(key).name), args, plain ? null : fails),
        );
    } else if (is<Id<InstanceKey>>(destination)) {
        const own = page.body.id;
        if (is<Id<InstanceKey>>(own) && own.position === destination.position) {
            frame.recurse();
        }
        const point = call.invoke.node;
        if (is<Id<InstanceKey>>(own) && is<ExpressionRef>(point) && page.layout.families.generic(own)) {
            const key = page.layout.families.source.requirement(own, point);
            if (key !== null) {
                const receiver = page.program.types.at(key.owner).shape;
                if (is<TypeVariable>(receiver) && page.layout.families.binder(page.program, own, receiver) !== null) {
                    const method = requirementName(page.program.name(key.member));
                    const effect = page.layout.families.groups.requirementFails(key)
                        ? page.layout.families.groups.requirementCallFails(page.body, point)
                        : null;
                    return frame.expression(new Dispatch(method, args, effect));
                }
            }
        }
        let invocationRow = new Invoke(page.layout.routines.at(destination), args, fails);
        invocationRow.unit = page.program.types
            .kind(page.program.instance(destination).signature.result)
            .same(kindVoid);
        if (invocationRow.item.owner !== null && !invocationRow.item.directMethod(true)) {
            invocationRow.ownerActuals = ownerTypes(frame.tree, page, call.invoke, destination, args);
        }
        invocationRow.actuals = callTypes(frame.tree, page, call.invoke, destination, args);
        result = frame.expression(invocationRow);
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
export function ownCircle(page: Source, callee: uint32): boolean {
    const own = page.body.id;
    const selection: borrow<Selection> = page.layout.selection;
    const body = is<Id<InstanceKey>>(own) ? selection.facts.bodies.instance(own) : selection.facts.bodies.closure(own);
    const circle = selection.frameCircle(body);
    const other = selection.frameCircle(callee);
    return circle !== null && other !== null && circle === other;
}

export function pinned(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    const run = frame.tree.expressions.run(inputs);
    return frame.expression(new Builtin("std::boxed::Box::pin", run, false));
}
