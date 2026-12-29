import { PairIndex } from "../../../base/identity/pair-index.js";
import { Call as Invocation } from "../../../core/bodies/expressions.js";
import type { Child } from "../../../core/bodies/links.js";
import { ExpressionRef, Invoke, type Point } from "../../../core/bodies/structure.js";
import { Call, type Target } from "../../../core/operations/call.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { Error, is, move, type borrow, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../../platform/list.js";
import type { SelectedKernels } from "../selection/demand.js";
import type { Suppliers } from "../selection/suppliers.js";
import { CallbackSupplier, Device } from "./bodies.js";
import type { Observations } from "./observations.js";

export function producer(view: Observations, invoke: Point): OperationId {
    const node = invoke.node;
    if (!is<ExpressionRef>(node) || view.points.count(invoke) !== 1) {
        throw new Error("Missing or ambiguous call at invoke");
    }
    const row = rowAt(view.code.body.structure().expressions, node.position);
    const op = view.points.operation(invoke, 0);
    if (
        !is<Invoke>(rowAt(row.site.phases, invoke.phase)) ||
        !is<Invocation<Child, Target>>(row.kind) ||
        row.kind.invoke.phase !== invoke.phase ||
        !is<Call>(view.code.body.row(op).operation)
    ) {
        throw new Error("Wrong call at invoke");
    }
    return op;
}

export function retainsTask(view: Observations, invoke: Point): boolean {
    const op = producer(view, invoke);
    return view.selected.index.retainsTask(view.number, op);
}

function input(
    view: Observations,
    suppliers: Suppliers,
    id: OperationId,
    position: uint32,
): List<CallbackSupplier> | null {
    let result = createList<CallbackSupplier>();
    if (is<Device>(view.domain)) {
        const kernels: borrow<SelectedKernels> = view.selected.kernels;
        const instance = kernels.devices.at(view.selectedNumber);
        const device = rowAt(view.program.kernels.devices, instance.position);
        const chosen = device.calls.lookup(id.position, position + 1);
        if (chosen !== null) {
            appendRow(result, new CallbackSupplier(kernels.deviceNumber(chosen), false, false));
        } else if (device.functions.lookup(id.position, position + 1) !== null) {
            return null;
        }
        return move(result);
    }
    const found = suppliers.input(view.program, view.selected, view.number, id, position);
    if (found === null) {
        return null;
    }
    // Separate builds can resolve to the same invocation. Preserve distinct
    // obligations while collapsing identical public answers.
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(found); i += 1) {
        const supplier = rowAt(found, i);
        let flags: uint32 = 0;
        if (supplier.callExecutor) {
            flags += 1;
        }
        if (supplier.endExecutor) {
            flags += 2;
        }
        if (seen.insert(supplier.invocation, flags, 0) === null) {
            appendRow(result, new CallbackSupplier(supplier.invocation, supplier.callExecutor, supplier.endExecutor));
        }
    }
    return move(result);
}

export function callbacks(
    view: Observations,
    suppliers: Suppliers,
    invoke: Point,
): List<List<CallbackSupplier> | null> {
    const id = producer(view, invoke);
    const node = invoke.node;
    const call = view.code.body.row(id).operation;
    if (!is<ExpressionRef>(node) || !is<Call>(call)) {
        throw new Error("Missing callback inputs");
    }
    const row = rowAt(view.code.body.structure().expressions, node.position);
    if (!is<Invocation<Child, Target>>(row.kind)) {
        throw new Error("Missing call expression");
    }
    const offset: uint32 = row.kind.receiver === null ? 0 : 1;
    const count = rowCount(row.kind.inputs);
    if (call.inputs.count !== count + offset) {
        throw new Error("Wrong call input correspondence");
    }
    let sets = createList<List<CallbackSupplier> | null>();
    for (let i: uint32 = 0; i < count; i += 1) {
        appendRow<List<CallbackSupplier> | null>(sets, input(view, suppliers, id, i + offset));
    }
    return move(sets);
}
