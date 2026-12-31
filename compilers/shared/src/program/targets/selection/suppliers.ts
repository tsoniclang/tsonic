import { PairIndex } from "../../../base/identity/pair-index.js";
import { Begin } from "../../../core/operations/build.js";
import type { ClassLayout, RecordLayout } from "../../../core/storage/layout.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Borrow, Write } from "../../../core/operations/transfer.js";
import { optionalPayload } from "../../types/type-contents.js";
import { kindCallable } from "../../../types/domains/domains.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Body } from "../../../core/bodies/body.js";
import { Id } from "../../../base/identity/id.js";
import { Call } from "../../../core/operations/call.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { InstanceKey } from "../../../core/storage/key.js";
import { argument, buildAt } from "../../rows/function-source.js";
import { ArmStep, SharedStep, type Taken } from "../../../core/storage/place.js";
import { AggregateConstant, type Constant, storedType } from "../../../core/storage/constant.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import {
    is,
    move,
    type borrow,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../../../platform/core.js";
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

function callable(program: Program, type: TypeId): boolean {
    return program.types.kind(optionalPayload(program, type) ?? type).same(kindCallable);
}

function independentSources(
    program: Program,
    selection: Facts,
    graph: SupplyGraph,
    sources: owned<List<Supplier> | null>,
): boolean {
    if (sources === null) {
        return false;
    }
    // Reuse the supplier list as the work list. A captured callable can
    // itself own another callable, including one built at the same site.
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < rowCount(sources); i += 1) {
        const supplier: Supplier = rowAt(sources, i);
        const source = supplier.source;
        if (is<Id<InstanceKey>>(source) || seen.insert(supplier.body, source.position, 0) !== null) {
            continue;
        }
        const creator: borrow<Body> = selection.bodies.code(program, supplier.body).body;
        const build = buildAt(creator.rows, source);
        for (let j: uint32 = 0; j < build.captures.count; j += 1) {
            const capture = creator.capture(creator.at(build.captures, j));
            const value = creator.slot(capture.value);
            if (!value.content.owned()) {
                return false;
            }
            if (!selection.contents.containsLoan(value.type)) {
                continue;
            }
            if (!callable(program, value.type)) {
                return false;
            }
            const nested = graph.stored(program, supplier.body, capture.value, source);
            if (nested === null) {
                return false;
            }
            for (let k: uint32 = 0; k < rowCount(nested); k += 1) {
                appendRow(sources, rowAt(nested, k));
            }
        }
    }
    return true;
}

// Combine every reachable installation by the identity of its closed field.
// An enclosing loan retains that identity. A mutable loan of the field
// itself lets its next supplier enter through a different place.
class FieldSupplies {
    built: Uint32Vector;
    fields: Uint32Vector;
    uncertain: Uint32Vector;

    constructor(program: Program) {
        this.built = zeros(program.types.count());
        this.fields = zeros(program.rows.fields.count());
        this.uncertain = zeros(program.types.count());
    }

    publish(program: Program, selection: Facts, type: TypeId, result: mut<PairIndex>): void {
        const sources = this.built.at(type.position);
        if (sources === 2 || program.types.open(type) || selection.outside.supplies(type)) {
            return;
        }
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return;
        }
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const id = program.at(fields, j);
            const state = this.fields.at(id.position);
            if (state === 2 || (state === 0 && sources !== 0)) {
                continue;
            }
            const field = program.field(id);
            if (!field.content.owned() || !callable(program, field.type)) {
                continue;
            }
            if (field.origin === null) {
                const payload = optionalPayload(program, field.type) ?? field.type;
                if (this.uncertain.at(payload.position) !== 0) {
                    continue;
                }
            } else if (!field.frozen) {
                continue;
            }
            result.insert(0, id.position, 1);
        }
    }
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

    independent(program: Program, selection: Facts): PairIndex {
        let result = new PairIndex();
        let stores = new FieldSupplies(program);
        for (let i: uint32 = 0; i < program.rows.constants.count(); i += 1) {
            const value = program.value(new Id<Constant>(i));
            if (is<AggregateConstant>(value)) {
                stores.built.replace(value.type.position, 2);
            }
        }
        for (let body: uint32 = 0; body < selection.bodies.count; body += 1) {
            if (!selection.index.body(body)) {
                continue;
            }
            const code = selection.bodies.code(program, body);
            const owner: borrow<Body> = code.body;
            for (let i: uint32 = 0; i < owner.inputs.count; i += 1) {
                const input = owner.at(owner.inputs, i);
                if (
                    callable(program, owner.slot(input).type) &&
                    independentSources(program, selection, this.graph, this.graph.stored(program, body, input, null))
                ) {
                    result.insert(body + 1, i, 1);
                }
            }
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = owner.row(id).operation;
                if (is<Begin>(op) && stores.built.at(op.type.position) === 0) {
                    stores.built.replace(op.type.position, 1);
                }
                const location = is<Write>(op) ? op.place : is<Borrow>(op) && op.access.mutable() ? op.place : null;
                if (location === null) {
                    continue;
                }
                const place = owner.place(location);
                if (place.steps.count === 0 || !callable(program, place.type)) {
                    continue;
                }
                const field = selection.loans.terminalField(program, body, owner.rows, location);
                if (field === null) {
                    const last = owner.step(owner.at(place.steps, place.steps.count - 1));
                    if (is<SharedStep>(last) || is<ArmStep>(last)) {
                        const payload = optionalPayload(program, place.type) ?? place.type;
                        stores.uncertain.replace(payload.position, 1);
                    }
                    continue;
                }
                const index = field.field.position;
                if (!is<Write>(op)) {
                    stores.fields.replace(index, 2);
                } else if (stores.fields.at(index) !== 2) {
                    const sources = this.graph.stored(program, body, op.value, id);
                    stores.fields.replace(
                        index,
                        independentSources(program, selection, this.graph, move(sources)) ? 1 : 2,
                    );
                }
            }
        }
        for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
            const layout = program.rows.classes.at(new Id<ClassLayout>(i));
            if (layout.form.category === null && layout.form.external === null) {
                stores.publish(program, selection, layout.type, result);
            }
        }
        for (let i: uint32 = 0; i < program.rows.records.count(); i += 1) {
            stores.publish(program, selection, program.rows.records.at(new Id<RecordLayout>(i)).type, result);
        }
        return move(result);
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
