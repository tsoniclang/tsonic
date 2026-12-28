import type { Dispatch } from "./selection/dispatch.js";
// LLD 9 §6. A job convention follows a whole value. Its possible suppliers flow in one direction.
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { Graph } from "../../base/order/graph.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { filled, functionInput, wholeSlot } from "../../core/bodies/fillers.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { bodyOfTarget, Call, externalOfTarget } from "../../core/operations/call.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Borrow } from "../../core/operations/transfer.js";
import type { InstanceId, InstanceKey, ModuleConstantKey } from "../../core/storage/key.js";
import type { Taken } from "../../core/storage/place.js";
import { type Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { boundReceiver } from "../../source/facts.js";
import { kindCallable } from "../../types/domains/domains.js";
import { SlotSpace } from "../rows/body-list.js";
import { argument, namedFunction } from "../rows/function-source.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./selection/selection.js";

export class Supplier implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly source: OperationId | InstanceId;
    readonly value: Taken;
    readonly operation: OperationId | null;
    readonly position: uint32;

    constructor(body: uint32, source: OperationId | InstanceId, value: Taken, operation: OperationId | null, position: uint32) {
        this.body = body;
        this.source = source;
        this.value = value;
        this.operation = operation;
        this.position = position;
    }
}

// One edge per actual value. A constant is a distinct occurrence at every use.
class Table {
    readonly space: SlotSpace;
    incoming: Graph;
    starts: Graph;
    seeds: List<Supplier>;
    unknown: Uint32Vector;
    jobs: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        const space = new SlotSpace(program, selection.bodies);
        const count = space.count;
        this.space = move(space);
        this.incoming = new Graph(count);
        this.starts = new Graph(count);
        this.seeds = createList<Supplier>();
        this.unknown = zeros(count);
        this.jobs = zeros(count);
    }

    start(this: mut<Table>, node: uint32, supplier: Supplier): void {
        this.starts.connect(node, rowCount(this.seeds));
        appendRow(this.seeds, supplier);
    }

    gather(node: uint32): List<Supplier> | null {
        let seen = new PairIndex();
        let pending = new Uint32Vector(0xffff_ffff);
        let found = createList<Supplier>();
        pending.append(node);
        while (pending.count() !== 0) {
            const at = pending.pop();
            if (seen.insert(at, 0, 0) !== null) continue;
            if (this.unknown.at(at) !== 0) return null;
            if (this.starts.first(at) === 0 && this.incoming.first(at) === 0) return null;
            for (let e = this.starts.first(at); e !== 0; e = this.starts.next(e)) {
                appendRow(found, rowAt(this.seeds, this.starts.target(e)));
            }
            for (let e = this.incoming.first(at); e !== 0; e = this.incoming.next(e)) pending.append(this.incoming.target(e));
        }
        return rowCount(found) === 0 ? null : move(found);
    }
}

class Site implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly id: OperationId;

    constructor(body: uint32, id: OperationId) {
        this.body = body;
        this.id = id;
    }
}

class Scan {
    private table: mut<Table, table>;
    private neighbors: Graph;

    constructor(table: mut<Table>) {
        this.neighbors = new Graph(table.space.count);
        this.table = table;
    }

    private connect(this: mut<Scan>, from: uint32, to: uint32): void {
        this.table.incoming.connect(to, from);
        this.neighbors.connect(from, to);
        this.neighbors.connect(to, from);
    }

    private take(this: mut<Scan>, program: Program, site: Site, value: Taken, position: uint32, to: uint32): void {
        if (is<Id<Slot>>(value)) {
            const from = this.table.space.at(site.body, value);
            this.connect(from, to);
            return;
        }
        const target = namedFunction(program.rows, value);
        if (target === null) this.table.unknown.replace(to, 1);
        else this.table.start(to, new Supplier(site.body, target, value, site.id, position));
    }

    private build(this: mut<Scan>, program: Program, selection: Selection, site: Site, operation: ClosureBuild): void {
        const body = selection.bodies.closure(operation.body);
        const to = this.table.space.at(site.body, operation.result);
        this.table.start(to, new Supplier(site.body, site.id, operation.result, site.id, 0));
        for (let i: uint32 = 0; i < operation.captures.count; i += 1) {
            const rows: borrow<BodyRows> = selection.bodies.code(program, site.body).body.rows;
            const slot = rows.captures.at(rows.pool.at(operation.captures, i)).value;
            if (!program.types.kind(rows.slots.at(slot).type).same(kindCallable)) continue;
            const source = this.table.space.at(site.body, slot);
            const capture = this.table.space.listed(program, selection.bodies, body, true, i);
            this.connect(source, capture);
        }
    }

    private call(this: mut<Scan>, program: Program, selection: Selection, site: Site, operation: Call): void {
        const native = externalOfTarget(operation.target);
        const target = bodyOfTarget(operation.target);
        for (let i: uint32 = 0; i < operation.inputs.count; i += 1) {
            const value = argument(selection.bodies.code(program, site.body).body.rows, operation, i);
            if (native !== null && is<Id<Slot>>(value)) {
                const bound = program.external(native).rules.input(i).bound;
                if (bound !== null && bound.same(boundReceiver)) {
                    const slot = this.table.space.at(site.body, value);
                    this.table.jobs.replace(slot, 1);
                }
            }
            if (target === null) continue;
            const callee = is<Id<InstanceKey>>(target) ? target.position : selection.bodies.closure(target);
            const body: borrow<Body> = selection.bodies.code(program, callee).body;
            if (i >= body.inputs.count) continue;
            const parameter = body.rows.pool.at<Slot>(body.inputs, i);
            if (!program.types.kind(body.slot(parameter).type).same(kindCallable)) continue;
            const to = this.table.space.at(callee, parameter);
            this.take(program, site, value, i, to);
        }
    }

    private operation(this: mut<Scan>, program: Program, selection: Selection, site: Site): void {
        const rows: borrow<BodyRows> = selection.bodies.code(program, site.body).body.rows;
        const operation = rows.operations.at(site.id).operation;
        if (is<ClosureBuild>(operation)) {
            this.build(program, selection, site, operation);
            return;
        }
        if (is<Call>(operation)) this.call(program, selection, site, operation);
        if (is<Borrow>(operation) && operation.access.mutable()) {
            const slot = wholeSlot(rows, operation.place);
            if (slot !== null) this.table.unknown.replace(this.table.space.at(site.body, slot), 1);
        }
        const result = filled(rows, operation);
        if (result === null || !program.types.kind(rows.slots.at(result).type).same(kindCallable)) return;
        const to = this.table.space.at(site.body, result);
        const input = functionInput(rows, operation);
        if (input === null) {
            this.table.unknown.replace(to, 1);
            return;
        }
        const value = is<Id<ModuleConstantKey>>(input) ? program.constant(input).value : input;
        this.take(program, site, value, 0, to);
    }

    // An outside caller means that ordinary direct calls cannot exhaust the supplies.
    private outside(this: mut<Scan>, program: Program, selection: Selection, body: uint32): void {
        const inputs = selection.bodies.code(program, body).body.inputs;
        for (let i: uint32 = 0; i < inputs.count; i += 1) {
            const node = this.table.space.listed(program, selection.bodies, body, false, i);
            this.table.unknown.replace(node, 1);
        }
    }

    run(this: mut<Scan>, program: Program, selection: Selection): void {
        const dispatch: borrow<Dispatch> = selection.dispatch;
        for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
            const body = dispatch.source(i);
            if (body < selection.bodies.count) this.outside(program, selection, body);
        }
        for (let body: uint32 = 0; body < selection.bodies.count; body += 1) {
            if (!selection.index.body(body)) continue;
            if (body < selection.bodies.instances) {
                const instance = new Id<InstanceKey>(body);
                if (selection.index.entry(instance) || program.runtimeSource(instance)) this.outside(program, selection, body);
            }
            const code = selection.bodies.code(program, body);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) this.operation(program, selection, new Site(body, id));
        }
        this.neighbors.spread(this.table.jobs);
    }
}

export class Suppliers {
    private readonly table: Table;

    constructor(program: Program, selection: Selection) {
        let table = new Table(program, selection);
        let scan = new Scan(table);
        scan.run(program, selection);
        this.table = move(table);
    }

    carriesJob(body: uint32, slot: SlotId): boolean { return this.table.jobs.at(this.table.space.at(body, slot)) !== 0; }

    resolve(program: Program, selection: Selection, body: uint32, value: Taken): List<Supplier> | null {
        if (body >= selection.bodies.count || !selection.index.body(body)) return null;
        if (is<Id<Slot>>(value)) return this.table.gather(this.table.space.at(body, value));
        const instance = namedFunction(program.rows, value);
        if (instance === null) return null;
        let result = createList<Supplier>();
        appendRow(result, new Supplier(body, instance, value, null, 0));
        return move(result);
    }
}
