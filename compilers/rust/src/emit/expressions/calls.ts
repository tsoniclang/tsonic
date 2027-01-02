import type { Requirements } from "@program/targets/needs/carry";
import type { Families } from "../../layout/definitions.js";
import { DirectField } from "../../tree/choices.js";
import { type PublishedExpression, Declared } from "@program/targets/control/bodies";
import { Call as CallNeed, type NeedId, Site } from "@program/targets/needs/need";
import { Fixed } from "@program/targets/needs/supply";
import { effectNever, type Contract } from "@program/targets/needs/range";
import { memberRead } from "../../layout/union.js";
import { OverloadKey, RequirementKey } from "@core/storage/key";
import type { Tree } from "../../tree/tree.js";
import { contextArgument, memberContext } from "../types/evaluations.js";
import { callTypes, copyUse, ownerTypes } from "../types/generic.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Call, Literal, Read } from "@core/bodies/expressions";
import { BindingRef } from "@core/bodies/structure";
import { MachineTarget } from "@core/operations/machine";
import type { ClosureId, ClosureKey, ExternalKey, InstanceKey } from "@core/storage/key";
import type { CallSignature } from "@core/storage/signature";
import { Error, is } from "@platform/core";
import type { borrow, ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Callable, DispatchSlot, Task } from "@program/targets/control/bodies";
import type { Invocation, Target as SharedTarget } from "@program/targets/control/bodies";
import { CopyValue, Deferred, Immediate, Lend, MoveValue } from "@program/targets/control/events";
import type { Use } from "@program/targets/control/events";
import type { Selection } from "@program/targets/publication/select";
import { readPassing, type PassingMode } from "@types/rows/type-rows";
import { kindString, kindUnion, kindVoid } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { proceed } from "../cleanup/entries.js";
import { directBase, jointGrant } from "./adjacent.js";
import { borrowPlace, literalRead, placeReference, readsUnion } from "./places.js";
import { separate } from "./separate.js";
import { readOperand } from "./results.js";
import { eventAt } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import { type Source, sourceSignature, directRoutine } from "../frame/source.js";
import { jobAt } from "../operations/job.js";
import { machineCall } from "../operations/machine.js";
import { Forms } from "../types/typing.js";
import { stable } from "../values/constant.js";
import { deliverUnion, storedView, wholeArgument } from "../values/union.js";
import { callerArgument, contractExecutor, externalExecutor } from "../../layout/driver.js";
import { concat } from "../../platform/format.js";
import { externalName, operationName, requirementName } from "../../selection/names.js";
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
    Variable,
    Chosen,
    IfValue,
    Optional,
    TailValue,
} from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import type { Run } from "../../tree/run.js";
import { Hold, Store } from "../../tree/statement.js";
import { ArrowForm } from "../../tree/type.js";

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
    if (!is<Field>(x) || !is<Field>(y) || !is<DirectField>(x.storage) || !is<DirectField>(y.storage)) {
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
    if (changing && (!is<Lend>(use.access) || !is<Immediate>(use.activation))) {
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
        ? use.mode.read() && page.body.place(use) !== null
        : is<CopyValue>(use.access) || use.sourceUnchanged;
    const type = page.body.expression(use.expression).type;
    const union = is<Lend>(use.access) ? page.program.types.kind(type).same(kindUnion) : readsUnion(page, use);
    if (!lent || !union || storedView(frame, page, use)) {
        return value;
    }
    return borrowPlace(frame, page, use, value, true);
}

// A result can lend out of this argument and outlive the statement. A literal then needs a lasting home.
function literalHome(frame: mut<Frame>, page: Source, use: Use): ExpressionId | null {
    const kind: borrow<PublishedExpression> = page.body.expression(use.expression).kind;
    return is<Literal>(kind) ? stable(frame.tree, new Forms(page.program, page.layout), kind.constant) : null;
}

export function prepareInput(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    position: uint32,
    use: Use,
): void {
    const target: borrow<SharedTarget> = call.target.target;
    if (!use.mode.read()) {
        return;
    }
    if (is<Id<ExternalKey>>(target) && page.layout.wholeString(target, position)) {
        frame.wholeInputs.insert(use.expression.position, 0, 1);
        return;
    }
    const body = directRoutine(page, call.target.target);
    if (body === null) {
        return;
    }
    const saved = use.save;
    if (saved !== null && page.body.binding(saved).mode.owned()) {
        return;
    }
    const inputs = page.program.instance(body).signature.inputs;
    const formal = page.program.input(page.program.at(inputs, position));
    if (page.layout.wholeInput(body, position, formal.type)) {
        frame.wholeInputs.insert(use.expression.position, 0, 1);
    }
}

// A formal &mut T supplies the reborrow. A by-value T may move the
// reference even if the actual type happens to be a reference.
function directReference(frame: Frame, value: ExpressionId, changing: boolean): ExpressionId {
    const address = frame.tree.expressionAt(value);
    if (changing) {
        return frame.tree.reborrow(value);
    }
    if (!is<Address>(address) || !address.reference || address.mutable) {
        return value;
    }
    const source = frame.tree.expressionAt(address.place);
    if (!is<Load>(source) || !frame.tree.isReference(source.pointer)) {
        return value;
    }
    if (!source.safe) {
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

function invocationNeed(page: Source, call: Call<Use, Invocation>): NeedId {
    const families: borrow<Families> = page.layout.families;
    const written = families.written.at(page.body.id);
    const own = written.own;
    const site = new Site(written.path, call.invoke);
    if (own !== null) {
        const requirements: borrow<Requirements> = families.requirements;
        const uses = requirements.declared().here(own, site);
        for (let i: uint32 = 0; i < uses.count(); i += 1) {
            const id = uses.at(i);
            if (is<CallNeed>(requirements.need(id).fact)) {
                return id;
            }
        }
    }
    throw new Error("Missing call at a declared Rust invocation");
}

function memberContract(page: Source, call: Call<Use, Invocation>): borrow<Contract, page> {
    const contract: borrow<Contract | null> = page.layout.families.requirements.range(
        invocationNeed(page, call),
    ).contract;
    if (contract === null) {
        throw new Error("Missing contract of a declared Rust invocation");
    }
    return contract;
}

function activate(frame: mut<Frame>, page: Source, use: Use, values: mut<IdList<Expression>>, index: uint32): void {
    const value = values.at(index);
    const type = page.body.expression(use.expression).type;
    if (page.layout.pointer(type, use.mode) && !frame.tree.isReference(value)) {
        values.replace(index, borrowPlace(frame, page, use, value, false));
    }
}

function grantInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): void {
    const grant = jointGrant(page, use);
    if (grant !== null) {
        frame.tree.joint.insert(value.position, 0, grant);
    }
}

function callableStorage(page: Source, call: Call<Use, Invocation>): TypeId {
    const callee: borrow<Use | null> = call.callee;
    if (callee !== null) {
        return page.expressionStorage(callee.expression);
    }
    const signature: borrow<CallSignature | TypeId> = call.target.signature;
    if (is<Id<TypeRow>>(signature)) {
        return signature;
    }
    throw new Error("Missing Rust callable value");
}

function pointerInput(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    const place = frame.tree.isReference(value) ? frame.tree.dereference(value) : value;
    const view = readOperand(frame, page, use, place);
    return view.same(place) ? value : placeReference(frame, view, false);
}

function workerInput(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    index: uint32,
    value: ExpressionId,
): ExpressionId | null {
    const worker = call.target.scopedWorker;
    let operand = value;
    if (worker !== null) {
        const inputs = page.program.instance(worker).signature.inputs;
        const parameter = page.program.input(page.program.at(inputs, index));
        operand = deliverUnion(frame, page, rowAt(call.inputs, index), value, parameter.type);
    }
    return jobAt(frame, page, call, index, operand);
}

function declaredInput(page: Source, signature: TypeId, index: uint32, actual: TypeId): TypeId {
    const formal = page.program.types.parameterType(signature, index);
    if (!page.program.types.kind(formal).same(kindUnion)) {
        return actual;
    }
    return page.program.types.open(formal) && page.program.types.kind(actual).same(kindUnion) ? actual : formal;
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
    const destination: borrow<SharedTarget> = call.target.target;
    const signature: borrow<CallSignature | TypeId> = call.target.signature;
    const body = directRoutine(page, call.target.target);
    const source = sourceSignature(destination);
    const declaredMember = is<Declared>(destination) && is<RequirementKey | OverloadKey>(destination.key);
    const lends = is<Id<TypeRow>>(signature)
        ? source && page.program.types.resultBinding(signature).count() !== 0
        : !signature.content.owned();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const use: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        const deferred = is<Lend>(use.access) && !is<Immediate>(use.activation);
        if (deferred) {
            activate(frame, page, use, values, i);
        }
        let wanted: TypeId | null = null;
        let compact: PassingMode | null = null;
        let address = false;
        let changing = false;
        if (is<Id<TypeRow>>(signature)) {
            const input =
                source && !declaredMember && i >= offset && i - offset < page.program.types.parameterCount(signature);
            if (is<Callable>(destination) && input) {
                wanted = page.program.types.parameterType(signature, i - offset);
                const actual = callableStorage(page, call);
                const mode = page.program.types.parameterAccess(actual, i - offset);
                address =
                    page.layout.families.callbackScalar(actual, i - offset) ||
                    page.layout.pointer(page.program.types.parameterType(actual, i - offset), mode);
                changing = mode.mutable();
            } else if (is<Declared>(destination)) {
                const type = page.body.expression(use.expression).type;
                wanted = type;
                let mode = use.mode;
                if (declaredMember) {
                    const member: borrow<Contract> = memberContract(page, call);
                    const self = member.receiver;
                    if (i === 0 && self !== null) {
                        mode = self;
                    } else {
                        const position = self === null ? i : i - 1;
                        const key = destination.key;
                        if (is<RequirementKey>(key)) {
                            compact =
                                memberRead(page.program, key, position) !== null
                                    ? readPassing
                                    : page.layout.memberInput(key.member.position, position);
                        }
                        mode = compact ?? rowAt(member.inputs, position);
                    }
                } else if (input) {
                    mode = page.program.types.parameterAccess(signature, i - offset);
                    wanted = declaredInput(page, signature, i - offset, type);
                }
                address = page.layout.pointer(wanted, mode);
                changing = mode.mutable();
            } else if (is<MachineTarget>(call.target.target)) {
                wanted = call.target.target.storedInput(page.program.types, i);
            }
        } else {
            const input = page.program.input(page.program.at(signature.inputs, i));
            wanted = input.type;
            address = page.layout.pointer(input.type, input.content);
            changing = input.content.mutable();
        }
        if (is<Callable>(destination) && address && !changing && i >= offset) {
            const supplied = values.at(i);
            values.replace(i, pointerInput(frame, page, use, supplied));
        }
        const job = i < offset ? null : workerInput(frame, page, call, i - offset, values.at(i));
        if (job !== null) {
            values.replace(i, job);
        } else if (wanted !== null && body !== null && page.layout.wholeInput(body, i, wanted)) {
            const supplied = values.at(i);
            values.replace(i, wholeArgument(frame, page, use, supplied, wanted));
        } else if (wanted !== null) {
            const supplied = values.at(i);
            const target: borrow<SharedTarget> = call.target.target;
            const text =
                address &&
                !changing &&
                page.program.types.kind(wanted).same(kindString) &&
                (body !== null || (is<Id<ExternalKey>>(target) && !page.layout.wholeString(target, i)));
            const home = text ? literalRead(frame, supplied) : address && lends ? literalHome(frame, page, use) : null;
            const mode = body !== null ? page.layout.inputMode(body, i) : compact;
            const converted = home ?? deliverUnion(frame, page, use, supplied, wanted);
            const direct =
                body !== null &&
                address &&
                converted.same(supplied) &&
                page.body.expression(use.expression).type.same(wanted) &&
                (use.mode.read()
                    ? !deferred && use.save === null && (mode === null || mode.read())
                    : use.mode.mutable() && changing && mode === null);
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
        grantInput(frame, page, use, values.at(i));
    }
    proceed(frame, page, call.handoff);
    finishInputs(frame, page, call, values);
}

function finishInputs(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    const destination: borrow<SharedTarget> = call.target.target;
    const needsCaller = is<Id<ExternalKey>>(destination)
        ? externalExecutor(page.program, page.layout.selection, destination)
        : is<Declared>(destination) && is<RequirementKey | OverloadKey>(destination.key)
          ? contractExecutor(page.layout.selection, memberContract(page, call))
          : call.target.requiresExecutor;
    if (is<Declared>(destination) && is<RequirementKey | OverloadKey>(destination.key)) {
        if (needsCaller) {
            values.append(memberContext(frame.tree, page, invocationNeed(page, call).position));
        }
        return;
    }
    if (page.layout.selection.facts.driver.executor !== null) {
        const target = directRoutine(page, call.target.target);
        if (target !== null && taskBody(frame, page, call) === null) {
            const families: borrow<Families> = page.layout.families;
            const owner = page.body.id;
            const groups = families.groups();
            const forward =
                is<Id<InstanceKey>>(owner) &&
                is<Declared>(destination) &&
                families.disposals.conditional(groups.instance(owner)) &&
                families.disposals.conditional(groups.instance(target));
            const written = families.written.at(owner);
            const input = forward
                ? contextArgument(
                      frame.tree,
                      page,
                      target,
                      needsCaller,
                      written.supply(
                          invocationNeed(page, call),
                          new Site(written.path, call.invoke),
                          families.requirements,
                      ),
                  )
                : contextArgument(frame.tree, page, target, needsCaller, null);
            if (input !== null) {
                values.append(input);
                return;
            }
        }
    }
    if (needsCaller) {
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
        const read: borrow<PublishedExpression> = page.body.expression(input.expression).kind;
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

// Removing the explicit address may expose an earlier consuming trait candidate.
function methodSyntax(tree: Tree, page: Source, receiver: Use | null, invocation: Invoke): boolean {
    if (receiver === null || receiver.mode.owned()) {
        return true;
    }
    const first = tree.expressions.item(invocation.inputs, 0);
    if (!is<Address>(tree.expressionAt(first)) || tree.isReference(tree.methodReceiver(first))) {
        return true;
    }
    return !page.layout.consumes(page.body.expression(receiver.expression).type, invocation.item.name);
}

// A fixed answer names the declaration. The types of a particular call
// belong to its site, even if another use chose the same declaration.
function callImage(page: Source, site: Site, fixed: Id<InstanceKey>): Id<InstanceKey> {
    const requirements: borrow<Requirements> = page.layout.families.requirements;
    const events = requirements.events();
    const groups = requirements.groups();
    const target = groups.instance(fixed);
    const image = events.target(page.body.id, site);
    if (is<Id<InstanceKey>>(image) && groups.instance(image).same(target)) {
        return image;
    }
    // The operation can be excluded in this application and reached in a sibling.
    const members = groups.members(page.body.id);
    for (let i: uint32 = 0; i < rowCount(members); i += 1) {
        const next = events.target(rowAt(members, i), site);
        if (is<Id<InstanceKey>>(next) && groups.instance(next).same(target)) {
            return next;
        }
    }
    throw new Error("Missing selected application of a declared call");
}

function directInvocation(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    destination: Id<InstanceKey>,
    args: Run<Expression>,
): ExpressionId {
    const target: borrow<SharedTarget> = call.target.target;
    const open = is<Declared>(target) && !is<RequirementKey | OverloadKey>(target.key) ? target.key : null;
    const own = page.body.id;
    if (is<Id<InstanceKey>>(own) && own.position === destination.position) {
        frame.recurse();
    }
    const resultMode = call.target.fails
        ? true
        : page.layout.families.written.at(destination).body.signature.fails
          ? false
          : null;
    let invocationRow = new Invoke(page.layout.routines.at(destination), args, resultMode);
    invocationRow.unit = page.program.types.kind(page.program.instance(destination).signature.result).same(kindVoid);
    if (invocationRow.item.method) {
        invocationRow.receiverSyntax = methodSyntax(frame.tree, page, call.receiver, invocationRow);
    }
    const image =
        open === null || open.made()
            ? destination
            : callImage(page, new Site(page.layout.families.written.at(own).path, call.invoke), destination);
    if (invocationRow.item.owner !== null && !invocationRow.receiverSyntax) {
        invocationRow.ownerActuals = ownerTypes(frame.tree, page, open, image, args);
    }
    invocationRow.actuals = callTypes(frame.tree, page, open, image, args);
    return frame.expression(invocationRow);
}

function declaredCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    givenTarget: Declared,
    values: IdList<Expression>,
): ExpressionId {
    const invocation: borrow<Invocation> = call.target;
    const key = givenTarget.key;
    if (is<RequirementKey | OverloadKey>(key)) {
        const need = invocationNeed(page, call);
        const contract: borrow<Contract> = memberContract(page, call);
        const method = is<RequirementKey>(key)
            ? requirementName(page.program.name(key.member))
            : operationName(page.program.name(key.member), need.position);
        const args = frame.tree.expressions.run(values);
        let dispatch = new Dispatch(method, args, contract.fails === effectNever ? null : invocation.fails);
        if (is<OverloadKey>(key)) {
            const group = page.layout.families.bounds.operation(need);
            const path = concat("crate::tsonic_types::", rowAt(page.layout.structs.contracts, group));
            frame.tree.usage.name(path);
            dispatch.trait = path;
        }
        return frame.expression(dispatch);
    }
    if (key.made()) {
        const operator = directRoutine(page, call.target.target);
        if (operator !== null) {
            const inputs = frame.tree.expressions.run(values);
            return directInvocation(frame, page, call, operator, inputs);
        }
        if (invocation.fails || invocation.requiresExecutor) {
            throw new Error("Missing effectful copy implementation");
        }
        const item = values.at(0);
        const value = frame.tree.isReference(item) ? frame.tree.dereference(item) : item;
        const clone = copyUse(page, rowAt(call.inputs, 0), value);
        return clone === null ? value : frame.expression(clone);
    }
    const families: borrow<Families> = page.layout.families;
    const written = families.written.at(page.body.id);
    const site = new Site(written.path, call.invoke);
    const answer = written.form(invocationNeed(page, call), site, families.requirements);
    if (is<Fixed>(answer) && is<Id<InstanceKey>>(answer.term)) {
        const args = frame.tree.expressions.run(values);
        return directInvocation(frame, page, call, answer.term, args);
    }
    throw new Error("Declared Rust function has no written group");
}

function application(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation: borrow<Invocation> = call.target;
    const givenTarget: borrow<SharedTarget> = invocation.target;
    if (is<Declared>(givenTarget)) {
        return declaredCall(frame, page, call, givenTarget, values);
    }
    const destination: borrow<SharedTarget> = givenTarget;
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
                const read: borrow<PublishedExpression> = page.body.expression(callee.expression).kind;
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
        const type = callableStorage(page, call);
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
        result = directInvocation(frame, page, call, destination, args);
    } else if (is<Id<ClosureKey>>(destination)) {
        result = frame.expression(new Builtin(page.layout.routines.closure(destination), args, fails));
    } else if (is<Id<ExternalKey>>(destination)) {
        const external = page.layout.families.groups().external(destination) ?? destination;
        result = frame.expression(new Builtin(concat("crate::", externalName(external)), args, fails));
    } else {
        throw new Error("Missing Rust invocation target");
    }
    return result;
}

function directClosure(frame: Frame, page: Source, call: Call<Use, Invocation>): ClosureId | null {
    const callee: borrow<Use | null> = call.callee;
    if (!is<Callable>(call.target.target) || callee === null) {
        return null;
    }
    const read: borrow<PublishedExpression> = page.body.expression(callee.expression).kind;
    if (is<Read>(read) && is<BindingRef>(read.root)) {
        return frame.directTarget(read.root);
    }
    return null;
}

export function taskBody(frame: Frame, page: Source, call: Call<Use, Invocation>): uint32 | null {
    const target: borrow<SharedTarget> = call.target.target;
    const selection: borrow<Selection> = page.layout.selection;
    let index: uint32;
    const body = directRoutine(page, call.target.target);
    if (body !== null) {
        index = selection.facts.bodies.instance(body);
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
