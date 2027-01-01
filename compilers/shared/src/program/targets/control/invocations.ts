import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { expressionInputs } from "../../../core/bodies/children.js";
import type { Use } from "./events.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Requirement } from "../../../core/storage/layout.js";
import type { SelectedKernels } from "../selection/demand.js";
import type { Body } from "../../../core/bodies/body.js";
import { Id } from "../../../base/identity/id.js";
import { Call as InvocationNode, Literal, Read } from "../../../core/bodies/expressions.js";
import { type Child } from "../../../core/bodies/links.js";
import { ExpressionRef, Invoke, type Occurrence, sameNode } from "../../../core/bodies/structure.js";
import {
    Call,
    EvaluationTarget,
    SlotTarget,
    type Target as ProofTarget,
    ValueTarget,
} from "../../../core/operations/call.js";
import { MachineTarget } from "../../../core/operations/machine.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { BodyId, ExternalId, ExternalKey, InstanceKey } from "../../../core/storage/key.js";
import { roleAcknowledged } from "../../../core/storage/origin.js";
import { CallSignature } from "../../../core/storage/signature.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../../platform/list.js";
import { PassingMode, type TypeId } from "../../../types/rows/type-rows.js";
import { type Dispatch, valueType } from "../selection/dispatch.js";
import type { StorageUses } from "../selection/storage.js";
import { type Program, siteOf } from "../../rows/program.js";
import { SelectionIssue } from "../selection/facts.js";
import type { Suppliers } from "../selection/suppliers.js";
import {
    Callable,
    CallEffects,
    CallbackSupplier,
    Device,
    DispatchSlot,
    Invocation,
    Result,
    type Target,
} from "./bodies.js";
import type { Observations } from "./observations.js";

function input(
    view: Observations,
    suppliers: Suppliers,
    id: OperationId,
    position: uint32,
    owner: boolean | null,
): List<CallbackSupplier> | SelectionIssue | null {
    let result = createList<CallbackSupplier>();
    if (is<Device>(view.domain)) {
        const kernels: borrow<SelectedKernels> = view.selected.kernels;
        const instance = kernels.devices.at(view.selectedNumber);
        const device = rowAt(view.program.kernels.devices, instance.position);
        const chosen = device.calls.lookup(id.position, position + 1);
        if (chosen !== null) {
            appendRow(result, new CallbackSupplier(kernels.deviceNumber(chosen), false, false, false));
        } else if (device.functions.lookup(id.position, position + 1) !== null) {
            return null;
        }
        return move(result);
    }
    const found = suppliers.input(view.program, view.selected, view.number, id, position);
    if (found === null || rowCount(found) === 0) {
        if (owner !== null) {
            const site = siteOf(view.program, view.code.body.row(id).origin);
            return new SelectionIssue(null, "A kept local action has an unknown supplier", site, null);
        }
        return found === null ? null : move(result);
    }
    // Separate builds can resolve to the same invocation. Preserve distinct
    // obligations while collapsing identical public answers.
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(found); i += 1) {
        const supplier = rowAt(found, i);
        const needs = supplier.callExecutor || supplier.endExecutor;
        if (
            owner !== null &&
            !owner &&
            (needs || supplier.endFails || view.selected.failures.body(supplier.invocation))
        ) {
            const reason = needs
                ? "This action needs an executor. Use an executor scope for its retirement."
                : "This action can fail. Use an executor scope for its retirement.";
            return new SelectionIssue(null, reason, siteOf(view.program, view.code.body.row(id).origin), null);
        }
        let flags: uint32 = 0;
        if (supplier.callExecutor) {
            flags += 1;
        }
        if (supplier.endExecutor) {
            flags += 2;
        }
        if (seen.insert(supplier.invocation, flags, 0) === null) {
            appendRow(
                result,
                new CallbackSupplier(
                    supplier.invocation,
                    supplier.callExecutor,
                    supplier.endExecutor,
                    (owner ?? false) && needs,
                ),
            );
        }
    }
    return move(result);
}

function callbacks(
    view: Observations,
    suppliers: Suppliers,
    id: OperationId,
    call: Call,
    offset: uint32,
): List<List<CallbackSupplier> | null> | SelectionIssue {
    const to = call.target;
    const native = is<Id<ExternalKey>>(to) ? to : null;
    const count = call.inputs.count - offset;
    let sets = createList<List<CallbackSupplier> | null>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const context = native === null ? null : view.program.external(native).rules.input(i + offset).executor;
        const set = input(view, suppliers, id, i + offset, context === null ? null : context.owner);
        if (is<SelectionIssue>(set)) {
            return set;
        }
        appendRow<List<CallbackSupplier> | null>(sets, move(set));
    }
    return move(sets);
}

function slot(view: Observations, position: uint32, required: Id<Requirement>, result: Result): DispatchSlot | null {
    const dispatch: borrow<Dispatch> = view.selected.dispatch;
    const to = dispatch.nodes.requirement(required);
    let suppliers = createList<BodyId | ExternalId>();
    for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
        if (dispatch.target(i) === to) {
            const number = dispatch.source(i);
            if (number >= view.selected.bodies.count) {
                return null;
            }
            appendRow<BodyId | ExternalId>(suppliers, view.selected.bodies.identity(number));
        }
    }
    return new DispatchSlot(position, move(suppliers), result);
}

// The device checker has already followed the single definition and
// whole transfers. Only the checked argument receives that identity.
export function deviceText(view: Observations, id: ExpressionRef): Literal | null {
    if (!is<Device>(view.domain)) {
        return null;
    }
    const parent = view.points.parent(id);
    if (!is<ExpressionRef>(parent)) {
        return null;
    }
    const tree = view.code.body.structure();
    const row = rowAt(tree.expressions, parent.position);
    if (!is<InvocationNode<Child, ProofTarget>>(row.kind) || view.points.count(row.kind.invoke) !== 1) {
        return null;
    }
    const count = rowCount(row.kind.inputs);
    if (count === 0 || rowAt(row.kind.inputs, count - 1).expression.position !== id.position) {
        return null;
    }
    const index = view.selected.kernels.devices.at(view.selectedNumber);
    const device = rowAt(view.program.kernels.devices, index.position);
    const constant = device.checks.literal(view.points.operation(row.kind.invoke, 0));
    return constant === null ? null : new Literal(constant, null);
}

function device(view: Observations, id: OperationId): uint32 | null {
    if (!is<Device>(view.domain)) {
        return null;
    }
    const original = view.selected.kernels.devices.at(view.selectedNumber);
    const current = rowAt(view.program.kernels.devices, original.position);
    const destination = current.calls.lookup(id.position, 0);
    return destination === null ? null : view.selected.kernels.deviceNumber(destination);
}

export function invocation(
    view: Observations,
    expression: ExpressionRef,
    suppliers: Suppliers,
    storage: StorageUses,
): Invocation | SelectionIssue | null {
    const tree = view.code.body.structure();
    if (expression.owner.serial !== tree.owner.serial || expression.position >= rowCount(tree.expressions)) {
        return null;
    }
    const row = rowAt(tree.expressions, expression.position);
    if (!is<InvocationNode<Child, ProofTarget>>(row.kind)) {
        return null;
    }
    const invoke = row.kind.invoke;
    if (!sameNode(invoke.node, expression) || view.points.count(invoke) !== 1) {
        return null;
    }
    const id = view.points.operation(invoke, 0);
    const proof = view.code.body.row(id);
    const op = proof.operation;
    if (!is<Call>(op) || !is<Invoke>(rowAt(row.site.phases, invoke.phase))) {
        return null;
    }
    const offset: uint32 = row.kind.receiver === null ? 0 : 1;
    const count = rowCount(row.kind.inputs);
    if (op.inputs.count !== count + offset) {
        throw new Error("Wrong call input correspondence");
    }

    const call = view.selected.index.call(view.number, id, op);
    const to = call.target;
    const host = !is<Device>(view.domain);
    let executor = false;
    let contract: CallSignature | TypeId | null = null;
    let target: Target | null = null;
    if (is<Id<InstanceKey>>(to)) {
        target = to;
        contract = view.program.instance(to).signature;
        executor = host && view.selected.needsExecutor(view.selected.bodies.instance(to));
    } else if (is<Id<ExternalKey>>(to)) {
        const external = view.program.external(to);
        target = to;
        contract = external.signature;
        executor = host && external.rules.effects.needsExecutor;
    } else if (is<ValueTarget>(to)) {
        const known = to.known;
        const type = valueType(view.program, view.code.body, to.callee);
        if (is<EvaluationTarget>(known) || type === null) {
            return null;
        }
        const mode = new PassingMode(view.program.types.resultBinding(type).access);
        const loans = mode.owned() ? null : storage.loans(view.selected.loans.nodes.functionResult(view.program, type));
        const result = new Result(
            view.program.types.resultType(type),
            mode,
            view.program.types.resultBindingId(type),
            loans,
        );
        target = new Callable(known, to.mode.mutable(), result);
        contract = type;
        if (host) {
            const closure = view.selected.dispatch.directClosure(view.number, to);
            executor =
                closure === null
                    ? view.selected.needsExecutorValue(type)
                    : view.selected.needsExecutor(view.selected.bodies.closure(closure));
        }
    } else if (is<SlotTarget>(to)) {
        const body: borrow<Body> = view.code.body;
        if (call.inputs.count === 0) {
            return null;
        }
        const type = valueType(view.program, body, body.taken(body.at(call.inputs, 0)));
        if (type === null) {
            return null;
        }
        const required = view.program.requirementAt(type, to.position);
        const method = view.program.requirement(required).signature;
        const loans = method.content.owned()
            ? null
            : storage.loans(view.selected.loans.nodes.member(type, to.position, call.inputs.count));
        const result = new Result(method.result, method.content, method.origins, loans);
        target = slot(view, to.position, required, result);
        contract = method;
        executor = host && view.selected.needsExecutorRequirement(required);
    } else if (is<MachineTarget>(to)) {
        target = to;
        contract = to.type;
    }
    if (target === null || contract === null) {
        return null;
    }
    const supplied = callbacks(view, suppliers, id, call, offset);
    if (is<SelectionIssue>(supplied)) {
        return supplied;
    }
    let effects = new CallEffects(
        view.selected.failures.operation(view.program, view.number, id),
        executor,
        proof.origin.role.same(roleAcknowledged),
        view.selected.index.retainsTask(view.number, id),
        move(supplied),
    );
    if (host && is<Id<ExternalKey>>(to)) {
        effects.scopedWorker = view.selected.index.job(view.number, id);
    }
    return new Invocation(move(effects), move(target), view.domain, contract, device(view, id));
}

// A writer can emit a nested save before returning an inline expression.
// In f().a() + g().b(), saving g() must not move it ahead of a().
// Inspect only later subtrees. A save induced by ordering already has
// a natural save in the same subtree, so the ordinary use is sufficient.
export function savesWithin(view: Observations, known: mut<Uint32Vector>, use: Use): boolean {
    if (use.save !== null) {
        return true;
    }
    const tree = view.code.body.structure();
    const root = new ExpressionRef(tree.owner, use.expression.position);
    const state = known.at(root.position);
    if (state !== 0) {
        return state === 2;
    }
    if (is<Read | Literal>(rowAt(tree.expressions, root.position).kind)) {
        return false;
    }
    let pending = createList<ExpressionRef>();
    appendRow(pending, root);
    while (rowCount(pending) !== 0) {
        const at = popRow(pending);
        if (known.at(at.position) === 1) {
            continue;
        }
        if (
            known.at(at.position) === 2 ||
            (at.position !== root.position && view.use(view.points.edge(at)).save !== null)
        ) {
            // The walk stops at its first save. Only ancestors on the
            // current path can have an unfinished negative answer.
            let current: Occurrence = at;
            while (is<ExpressionRef>(current)) {
                known.replace(current.position, 2);
                if (current.position === root.position) {
                    break;
                }
                current = view.points.parent(current);
            }
            return true;
        }
        known.replace(at.position, 1);
        const row = rowAt(tree.expressions, at.position);
        if (is<Read | Literal>(row.kind)) {
            continue;
        }
        const inputs = expressionInputs(row);
        for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
            appendRow(pending, rowAt(inputs, i).expression);
        }
    }
    return false;
}

// How the called function takes an input. The position counts the receiver of the call, if it has one. The contract of
// a machine operation is only the type of its result.
export function formalMode(
    program: Program,
    call: Invocation,
    position: uint32,
    received: boolean,
): PassingMode | null {
    const signature = call.signature;
    if (is<CallSignature>(signature)) {
        const first: uint32 = received && !signature.receiver ? 1 : 0;
        return position < first ? null : program.input(program.at(signature.inputs, position - first)).content;
    }
    return is<MachineTarget>(call.target) ? null : program.types.parameterAccess(signature, position);
}

// Work backwards only to decide which earlier evaluations precede a
// saved observation. Hand the original order to every target.
export function strictOperands(
    view: Observations,
    known: mut<Uint32Vector>,
    children: List<Child>,
    call: Invocation | null,
    offset: uint32,
): List<Use> | null {
    let pending = createList<Use>();
    let saved = false;
    for (let i = rowCount(children); i !== 0; i -= 1) {
        const item = view.ordered(
            rowAt(children, i - 1),
            saved,
            call === null ? null : formalMode(view.program, call, i - 1 + offset, offset !== 0),
        );
        if (item === null) {
            return null;
        }
        saved = saved || (i > 1 && savesWithin(view, known, item));
        appendRow(pending, move(item));
    }
    let result = createList<Use>();
    while (rowCount(pending) !== 0) {
        appendRow(result, popRow(pending));
    }
    return move(result);
}
