// A job follows the value at one field path. Possible suppliers flow in one direction.
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import type { Body, BodyRows } from "../../../core/bodies/body.js";
import { filled, functionInput } from "../../../core/bodies/fillers.js";
import { Begin, ClosureBuild } from "../../../core/operations/build.js";
import { bodyOfTarget, Call, externalOfTarget } from "../../../core/operations/call.js";
import type { OperationId } from "../../../core/operations/operation.js";
import { Unpack } from "../../../core/operations/parts.js";
import { Borrow, Copy, Move, Write } from "../../../core/operations/transfer.js";
import type { InstanceId, InstanceKey, ModuleConstantKey } from "../../../core/storage/key.js";
import { FieldStep, TargetStep, type PlaceId, type Taken } from "../../../core/storage/place.js";
import { type Slot, type SlotId } from "../../../core/storage/slot.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { boundReceiver } from "../../../source/facts.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { TypeContents } from "../../types/type-contents.js";
import { kindCallable, kindRecord } from "../../../types/domains/domains.js";
import { type BodyList, SlotSpace } from "../../rows/body-list.js";
import { argument, buildAt, namedFunction } from "../../rows/function-source.js";
import type { Program } from "../../rows/program.js";
import type { DemandIndex, UseSite } from "../../rows/demand.js";
import type { Dispatch } from "./dispatch.js";
import type { Context } from "./cycles.js";
import type { Reached } from "./invocations.js";

// Both discovery and a completed selection read the same supply graph.
export class SupplyScope {
    readonly bodies: borrow<BodyList, bodies>;
    readonly index: borrow<DemandIndex, index>;
    readonly dispatch: borrow<Dispatch, dispatch>;

    readonly contents: borrow<TypeContents, contents>;

    constructor(bodies: BodyList, index: DemandIndex, dispatch: Dispatch, contents: TypeContents) {
        this.contents = contents;
        this.bodies = bodies;
        this.index = index;
        this.dispatch = dispatch;
    }
}

export class Supplier implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly source: OperationId | InstanceId;
    readonly value: Taken;
    readonly operation: OperationId | null;
    readonly position: uint32;

    constructor(
        body: uint32,
        source: OperationId | InstanceId,
        value: Taken,
        operation: OperationId | null,
        position: uint32,
    ) {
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

    constructor(program: Program, selection: SupplyScope) {
        const space = new SlotSpace(program, selection.bodies);
        const count = space.count;
        this.space = move(space);
        this.incoming = new Graph(count);
        this.starts = new Graph(count);
        this.seeds = createList<Supplier>();
        this.unknown = new Uint32Vector(0xffff_ffff);
        this.unknown.extend(count);
        this.jobs = new Uint32Vector(0xffff_ffff);
        this.jobs.extend(count);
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
            if (seen.insert(at, 0, 0) !== null) {
                continue;
            }
            if (this.unknown.at(at) !== 0) {
                return null;
            }
            if (this.starts.first(at) === 0 && this.incoming.first(at) === 0) {
                return null;
            }
            for (let e = this.starts.first(at); e !== 0; e = this.starts.next(e)) {
                appendRow(found, rowAt(this.seeds, this.starts.target(e)));
            }
            for (let e = this.incoming.first(at); e !== 0; e = this.incoming.next(e)) {
                pending.append(this.incoming.target(e));
            }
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

function carries(program: Program, selection: SupplyScope, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.same(kindCallable) || (kind.same(kindRecord) && selection.contents.functions(type));
}

class Scan {
    private table: mut<Table, table>;
    private neighbors: Graph;
    // One node per observed (parent, field). Only a field with a use
    // needs its suppliers, even if the same type occurs many times.
    private fields: PairIndex;
    private projected: Graph;
    private links: PairIndex;

    constructor(table: mut<Table>) {
        this.neighbors = new Graph(table.space.count);
        this.projected = new Graph(table.space.count);
        this.fields = new PairIndex();
        this.links = new PairIndex();
        this.table = table;
    }

    private connect(this: mut<Scan>, from: uint32, to: uint32): void {
        this.links.insert(from, to, 0);
    }

    private field(this: mut<Scan>, parent: uint32, index: uint32): uint32 {
        const next = this.table.incoming.count();
        const previous = this.fields.insert(parent, index, next);
        if (previous !== null) {
            return previous;
        }
        this.table.incoming.addNode();
        this.table.starts.addNode();
        this.table.unknown.append(0);
        this.table.jobs.append(0);
        this.neighbors.addNode();
        this.projected.addNode();
        return next;
    }

    // A projection can precede a transfer of its parent or follow it.
    // Visit each pair in whichever of the two steps comes second.
    private close(this: mut<Scan>): void {
        let link: uint32 = 0;
        let path: uint32 = 0;
        while (link < this.links.count() || path < this.fields.count()) {
            if (link < this.links.count()) {
                const from = this.links.leftAt(link);
                const to = this.links.rightAt(link);
                link += 1;
                this.table.incoming.connect(to, from);
                this.neighbors.connect(from, to);
                this.neighbors.connect(to, from);
                for (let e = this.projected.first(to); e !== 0; e = this.projected.next(e)) {
                    const row = this.projected.target(e);
                    const index = this.fields.rightAt(row);
                    const target = this.fields.valueAt(row);
                    const source = this.field(from, index);
                    this.connect(source, target);
                }
            } else {
                const parent = this.fields.leftAt(path);
                const index = this.fields.rightAt(path);
                const target = this.fields.valueAt(path);
                this.projected.connect(parent, path);
                path += 1;
                for (let e = this.table.incoming.first(parent); e !== 0; e = this.table.incoming.next(e)) {
                    const from = this.table.incoming.target(e);
                    const source = this.field(from, index);
                    this.connect(source, target);
                }
            }
        }
        // Parents are numbered before their descendants.
        for (let i: uint32 = 0; i < this.fields.count(); i += 1) {
            if (this.table.unknown.at(this.fields.leftAt(i)) !== 0) {
                this.table.unknown.replace(this.fields.valueAt(i), 1);
            }
        }
        this.neighbors.spread(this.table.jobs);
    }

    private place(this: mut<Scan>, rows: BodyRows, body: uint32, id: PlaceId): uint32 | null {
        const place = rows.places.at(id);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return null;
        }
        let node = this.table.space.at(body, root);
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const step = rows.steps.at(rows.pool.at(place.steps, i));
            if (is<FieldStep>(step)) {
                node = this.field(node, step.position);
            } else if (!is<TargetStep>(step)) {
                return null;
            }
        }
        return node;
    }

    private take(this: mut<Scan>, program: Program, site: Site, value: Taken, position: uint32, to: uint32): void {
        if (is<Id<Slot>>(value)) {
            const from = this.table.space.at(site.body, value);
            this.connect(from, to);
            return;
        }
        const target = namedFunction(program.rows, value);
        if (target === null) {
            this.table.unknown.replace(to, 1);
        } else {
            this.table.start(to, new Supplier(site.body, target, value, site.id, position));
        }
    }

    private build(
        this: mut<Scan>,
        program: Program,
        selection: SupplyScope,
        site: Site,
        operation: ClosureBuild,
    ): void {
        const body = selection.bodies.closure(operation.body);
        const to = this.table.space.at(site.body, operation.result);
        this.table.start(to, new Supplier(site.body, site.id, operation.result, site.id, 0));
        for (let i: uint32 = 0; i < operation.captures.count; i += 1) {
            const rows: borrow<BodyRows> = selection.bodies.code(program, site.body).body.rows;
            const slot = rows.captures.at(rows.pool.at(operation.captures, i)).value;
            if (!carries(program, selection, rows.slots.at(slot).type)) {
                continue;
            }
            const source = this.table.space.at(site.body, slot);
            const capture = this.table.space.listed(program, selection.bodies, body, true, i);
            this.connect(source, capture);
        }
    }

    private call(this: mut<Scan>, program: Program, selection: SupplyScope, site: Site, operation: Call): void {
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
            if (target === null) {
                continue;
            }
            const callee = is<Id<InstanceKey>>(target) ? target.position : selection.bodies.closure(target);
            const body: borrow<Body> = selection.bodies.code(program, callee).body;
            if (i >= body.inputs.count) {
                continue;
            }
            const parameter = body.rows.pool.at<Slot>(body.inputs, i);
            if (!carries(program, selection, body.slot(parameter).type)) {
                continue;
            }
            const to = this.table.space.at(callee, parameter);
            this.take(program, site, value, i, to);
        }
        const result = operation.result;
        if (
            result !== null &&
            carries(program, selection, selection.bodies.code(program, site.body).body.slot(result).type)
        ) {
            const to = this.table.space.at(site.body, result);
            if (target === null) {
                this.table.unknown.replace(to, 1);
            } else {
                const callee = is<Id<InstanceKey>>(target) ? target.position : selection.bodies.closure(target);
                const returned = this.table.space.result(program, selection.bodies, callee);
                this.connect(returned, to);
            }
        }
    }

    private operation(this: mut<Scan>, program: Program, selection: SupplyScope, site: Site): void {
        const rows: borrow<BodyRows> = selection.bodies.code(program, site.body).body.rows;
        const operation = rows.operations.at(site.id).operation;
        if (is<ClosureBuild>(operation)) {
            this.build(program, selection, site, operation);
            return;
        }
        if (is<Call>(operation)) {
            this.call(program, selection, site, selection.index.call(site.body, site.id, operation));
            return;
        }
        if (is<Unpack>(operation)) {
            const from = this.table.space.at(site.body, operation.value);
            for (let i: uint32 = 0; i < operation.parts.count; i += 1) {
                const part = rows.pool.at<Slot>(operation.parts, i);
                if (carries(program, selection, rows.slots.at(part).type)) {
                    const field = this.field(from, i);
                    const into = this.table.space.at(site.body, part);
                    this.connect(field, into);
                }
            }
            return;
        }
        if (is<Write>(operation)) {
            if (carries(program, selection, rows.places.at(operation.place).type)) {
                const to = this.place(rows, site.body, operation.place);
                if (to !== null) {
                    this.take(program, site, operation.value, 0, to);
                }
            }
            return;
        }
        const result = filled(rows, operation);
        if (result === null || is<Begin>(operation) || !carries(program, selection, rows.slots.at(result).type)) {
            return;
        }
        const to = this.table.space.at(site.body, result);
        const source = is<Move>(operation)
            ? operation.place
            : is<Copy>(operation)
              ? operation.place
              : is<Borrow>(operation)
                ? operation.place
                : null;
        if (source !== null) {
            const from = this.place(rows, site.body, source);
            if (from !== null) {
                if (is<Borrow>(operation) && operation.access.mutable()) {
                    this.table.unknown.replace(from, 1);
                }
                this.connect(from, to);
                return;
            }
        }
        const input = functionInput(rows, operation);
        if (input === null) {
            this.table.unknown.replace(to, 1);
            return;
        }
        const value = is<Id<ModuleConstantKey>>(input) ? program.constant(input).value : input;
        this.take(program, site, value, 0, to);
    }

    // An outside caller means that ordinary direct calls cannot exhaust the supplies.
    private outside(this: mut<Scan>, program: Program, selection: SupplyScope, body: uint32): void {
        const inputs = selection.bodies.code(program, body).body.inputs;
        for (let i: uint32 = 0; i < inputs.count; i += 1) {
            const node = this.table.space.listed(program, selection.bodies, body, false, i);
            this.table.unknown.replace(node, 1);
        }
    }

    run(this: mut<Scan>, program: Program, selection: SupplyScope): void {
        for (let body: uint32 = 0; body < selection.bodies.count; body += 1) {
            if (!selection.index.body(body)) {
                continue;
            }
            if (selection.dispatch.indirectCaller(body)) {
                this.outside(program, selection, body);
            }
            if (body < selection.bodies.instances) {
                const instance = new Id<InstanceKey>(body);
                if (selection.index.entry(instance)) {
                    this.outside(program, selection, body);
                }
            }
            const code = selection.bodies.code(program, body);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                this.operation(program, selection, new Site(body, id));
            }
        }
        this.close();
    }
}

export class SupplyGraph {
    private readonly table: Table;

    constructor(program: Program, selection: SupplyScope) {
        let table = new Table(program, selection);
        let scan = new Scan(table);
        scan.run(program, selection);
        this.table = move(table);
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        return this.table.jobs.at(this.table.space.at(body, slot)) !== 0;
    }

    resolve(program: Program, body: uint32, value: Taken): List<Supplier> | null {
        if (is<Id<Slot>>(value)) {
            return this.table.gather(this.table.space.at(body, value));
        }
        const instance = namedFunction(program.rows, value);
        if (instance === null) {
            return null;
        }
        let result = createList<Supplier>();
        appendRow(result, new Supplier(body, instance, value, null, 0));
        return move(result);
    }
}

// One boundary per private call. Follow the original argument before
// either adapter can contribute its own calls or captures.
function needsLaunch(context: Context, site: UseSite, graph: SupplyGraph, executor: Reached): boolean | null {
    const body = site.body;
    const id = site.operation;
    if (body === null || id === null) {
        throw new Error("Missing job input site");
    }
    const rows: borrow<BodyRows> = context.bodies.code(context.program, body).body.rows;
    const call = rows.operations.at(id).operation;
    if (!is<Call>(call)) {
        throw new Error("Missing job transfer");
    }
    const suppliers = graph.resolve(context.program, body, argument(rows, call, 0));
    if (suppliers === null) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(suppliers); i += 1) {
        const supplier = rowAt(suppliers, i);
        const source = supplier.source;
        if (is<Id<InstanceKey>>(source)) {
            if (executor.body(context.bodies.instance(source))) {
                return true;
            }
        } else {
            const code = context.bodies.code(context.program, supplier.body);
            const build = buildAt(code.body.rows, source);
            if (executor.body(context.bodies.closure(build.body))) {
                return true;
            }
        }
    }
    return false;
}

export class Jobs {
    private sites: List<UseSite>;
    private choices: List<InstanceId>;
    // The failed deferred call, even if a driver request failed in the same round.
    issue: UseSite | null;

    constructor() {
        this.sites = createList<UseSite>();
        this.choices = createList<InstanceId>();
        this.issue = null;
    }

    defer(this: mut<Jobs>, context: Context, target: InstanceId, site: UseSite): boolean {
        const plain = context.program.rows.plainJob;
        if (plain === null || !plain.same(target)) {
            return false;
        }
        appendRow(this.sites, site);
        return true;
    }

    count(): uint32 {
        return rowCount(this.choices);
    }
    site(at: uint32): UseSite {
        return rowAt(this.sites, at);
    }
    choice(at: uint32): InstanceId {
        return rowAt(this.choices, at);
    }

    install(index: mut<DemandIndex>): void {
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            const site = this.site(i);
            const body = site.body;
            const id = site.operation;
            if (body === null || id === null) {
                throw new Error("Missing selected job site");
            }
            index.choose(body, id, this.choice(i));
        }
    }

    close(this: mut<Jobs>, context: Context, index: DemandIndex, dispatch: Dispatch, executor: Reached): void {
        if (this.issue !== null || this.count() === rowCount(this.sites)) {
            return;
        }
        const scope = new SupplyScope(context.bodies, index, dispatch, context.contents);
        const graph = new SupplyGraph(context.program, scope);
        for (let i = this.count(); i < rowCount(this.sites); i += 1) {
            const needed = needsLaunch(context, this.site(i), graph, executor);
            if (needed === null) {
                this.issue = this.site(i);
                return;
            }
            const target = needed ? context.program.rows.freshJob : context.program.rows.plainJob;
            if (target === null) {
                throw new Error("Expected both admitted job wrappers");
            }
            appendRow(this.choices, target);
        }
    }
}
