import type { Body } from "../../../core/bodies/body.js";
import { Id } from "../../../base/identity/id.js";
import { Call } from "../../../core/operations/call.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { InstanceKey } from "../../../core/storage/key.js";
import { argument, buildAt } from "../../rows/function-source.js";
import type { Taken } from "../../../core/storage/place.js";
import { storedType } from "../../../core/storage/constant.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { is, move, type borrow, type ImplicitlyCopyable, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import { type Supplier, SupplyGraph, SupplyScope } from "./jobs.js";
import { KernelLinks } from "./kernel-links.js";
import type { Facts } from "./facts.js";

export class InputSupplier implements ImplicitlyCopyable {
    readonly supplier: Supplier;
    readonly invocation: uint32;
    readonly callExecutor: boolean;
    readonly endExecutor: boolean;

    readonly endFails: boolean;

    constructor(
        supplier: Supplier,
        invocation: uint32,
        callExecutor: boolean,
        endExecutor: boolean,
        endFails: boolean,
    ) {
        this.endFails = endFails;
        this.supplier = supplier;
        this.invocation = invocation;
        this.callExecutor = callExecutor;
        this.endExecutor = endExecutor;
    }
}

function evidence(program: Program, selection: Facts, supplier: Supplier): InputSupplier {
    const invocation = supplier.invocation(program, selection.bodies);
    const source = supplier.source;
    if (is<Id<InstanceKey>>(source)) {
        return new InputSupplier(supplier, invocation, selection.needsExecutor(invocation), false, false);
    }
    const creator: borrow<Body> = selection.bodies.code(program, supplier.body).body;
    const build = buildAt(creator.rows, source);
    let end = false;
    let fails = false;
    for (let i: uint32 = 0; i < build.captures.count; i += 1) {
        const capture = creator.capture(creator.at(build.captures, i));
        const value = creator.slot(capture.value);
        if (value.content.owned()) {
            end = end || selection.needsExecutorRelease(value.type);
            fails = fails || selection.failures.release(value.type);
        }
    }
    return new InputSupplier(supplier, invocation, selection.needsExecutor(invocation), end, fails);
}

export class Suppliers {
    readonly kernels: KernelLinks;
    private readonly graph: SupplyGraph;

    constructor(program: Program, selection: Facts) {
        this.kernels = new KernelLinks(program, selection);
        this.graph = new SupplyGraph(
            program,
            new SupplyScope(selection.bodies, selection.index, selection.dispatch, selection.contents),
        );
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        return this.graph.carriesJob(body, slot);
    }

    resolve(program: Program, selection: Facts, body: uint32, value: Taken): List<Supplier> | null {
        if (body >= selection.bodies.count || !selection.index.body(body)) {
            return null;
        }
        return this.graph.resolve(program, body, value, null);
    }

    input(
        program: Program,
        selection: Facts,
        body: uint32,
        operation: OperationId,
        position: uint32,
    ): List<InputSupplier> | null {
        if (body >= selection.bodies.count || !selection.index.body(body)) {
            return null;
        }
        const code = selection.bodies.code(program, body);
        if (!code.reached(operation)) {
            return null;
        }
        const call = code.body.row(operation).operation;
        if (!is<Call>(call) || position >= call.inputs.count) {
            return null;
        }
        const selected = selection.index.call(body, operation, call);
        const actual = argument(code.body.rows, selected, position);
        const type = is<Id<Slot>>(actual) ? code.body.slot(actual).type : storedType(program.value(actual));
        if (type === null || !selection.contents.functions(type)) {
            return createList<InputSupplier>();
        }
        const found = this.graph.resolve(program, body, actual, operation);
        if (found === null || rowCount(found) === 0) {
            return null;
        }
        let result = createList<InputSupplier>();
        for (let i: uint32 = 0; i < rowCount(found); i += 1) {
            appendRow(result, evidence(program, selection, rowAt(found, i)));
        }
        return move(result);
    }
}
