// A job follows the value at one field path. Possible suppliers flow in one direction.
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Graph } from "../../../base/order/graph.js";
import type { Body, BodyRows } from "../../../core/bodies/body.js";
import { filled, functionInput } from "../../../core/bodies/fillers.js";
import { Begin, ClosureBuild } from "../../../core/operations/build.js";
import { bodyOfTarget, Call, externalOfTarget } from "../../../core/operations/call.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Unpack } from "../../../core/operations/parts.js";
import { Borrow, Copy, Move, Write } from "../../../core/operations/transfer.js";
import type { InstanceId, InstanceKey, ModuleConstantKey } from "../../../core/storage/key.js";
import { AbsentConstant } from "../../../core/storage/constant.js";
import { ArmStep, FieldStep, TargetStep, type PlaceId, type Taken } from "../../../core/storage/place.js";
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
import { optionalPayload, type TypeContents } from "../../types/type-contents.js";
import { kindCallable, kindRecord } from "../../../types/domains/domains.js";
import { type BodyList, SlotSpace } from "../../rows/body-list.js";
import { argument, buildAt, namedFunction } from "../../rows/function-source.js";
import type { Program, ProgramRows } from "../../rows/program.js";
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
    invocation(program: Program, bodies: BodyList): uint32 {
        const source = this.source;
        if (is<Id<InstanceKey>>(source)) {
            return bodies.instance(source);
        }
        const code = bodies.code(program, this.body);
        return bodies.closure(buildAt(code.body.rows, source).body);
    }
}

// Labels 0 and 1 are local flow and entry into a closure's environment.
// Each call owns a pair of labels, even for its arguments, odd for its return.
const local: uint32 = 0;
const captured: uint32 = 1;
const unresolved: uint32 = 1;
const outsideCaller: uint32 = 2;
// These are witnesses for storage, never an authored invocation.
const retained: uint32 = 3;
const absent: uint32 = 4;
const payload: uint32 = 5;

// Walk backwards. Context zero is the submitted input. Every other context
// names one returned path plus one. Its formal inputs and the waiting callers
// meet at (context, call), in either order. Recursion revisits finite pairs.
class Search {
    pending: PairIndex;
    private matches: PairIndex;
    private callers: Graph;
    private actuals: Graph;

    constructor(node: uint32) {
        this.pending = new PairIndex();
        this.pending.insert(0, node, 0);
        this.matches = new PairIndex();
        this.callers = new Graph(0);
        this.actuals = new Graph(0);
    }

    private match(this: mut<Search>, context: uint32, call: uint32): uint32 {
        const index = this.matches.count();
        const prior = this.matches.insert(context, call, index);
        if (prior !== null) {
            return prior;
        }
        this.callers.addNode();
        this.actuals.addNode();
        return index;
    }

    follow(this: mut<Search>, context: uint32, label: uint32, from: uint32): void {
        if (label === local || label === captured) {
            this.pending.insert(label === local ? context : 0, from, 0);
        } else if ((label & 1) !== 0) {
            const child = from + 1;
            const key = this.match(child, label - 1);
            this.pending.insert(child, from, 0);
            this.callers.connect(key, context);
            for (let e = this.actuals.first(key); e !== 0; e = this.actuals.next(e)) {
                this.pending.insert(context, this.actuals.target(e), 0);
            }
        } else if (context === 0) {
            // The submission itself is inside this body. Any caller may reach it.
            this.pending.insert(0, from, 0);
        } else {
            const key = this.match(context, label);
            this.actuals.connect(key, from);
            for (let e = this.callers.first(key); e !== 0; e = this.callers.next(e)) {
                this.pending.insert(this.callers.target(e), from, 0);
            }
        }
    }
}

// One edge per actual value. A constant is a distinct occurrence at every use.
class Table {
    readonly space: SlotSpace;
    incoming: Graph;
    labels: Uint32Vector;
    reads: PairIndex;
    all: PairIndex;
    starts: Graph;
    seeds: List<Supplier>;
    unknown: Uint32Vector;
    jobs: Uint32Vector;

    constructor(program: Program, selection: SupplyScope) {
        const space = new SlotSpace(program, selection.bodies);
        const count = space.count;
        this.space = move(space);
        this.incoming = new Graph(count);
        this.labels = new Uint32Vector(0xffff_ffff);
        this.labels.append(local);
        this.reads = new PairIndex();
        this.all = new PairIndex();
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

    read(body: uint32, slot: SlotId, operation: OperationId | null): uint32 {
        const base = this.space.at(body, slot);
        if (operation === null) {
            return this.all.lookup(base, 0) ?? base;
        }
        return this.reads.lookup(base, operation.position) ?? base;
    }

    gather(node: uint32, storage: boolean): List<Supplier> | null {
        let witnessed = false;
        let search = new Search(node);
        let seen = new PairIndex();
        let found = createList<Supplier>();
        for (let i: uint32 = 0; i < search.pending.count(); i += 1) {
            const context = search.pending.leftAt(i);
            const at = search.pending.rightAt(i);
            const unknown = this.unknown.at(at);
            if (unknown === unresolved || (unknown === outsideCaller && context === 0)) {
                return null;
            }
            if (unknown === retained || unknown === absent || unknown === payload) {
                if (!storage) {
                    return null;
                }
                if (unknown === absent || (unknown === retained && context === 0)) {
                    witnessed = true;
                }
            }
            if (
                unknown !== retained &&
                unknown !== absent &&
                this.starts.first(at) === 0 &&
                this.incoming.first(at) === 0
            ) {
                return null;
            }
            for (let e = this.starts.first(at); e !== 0; e = this.starts.next(e)) {
                const seed = this.starts.target(e);
                if (seen.insert(seed, 0, 0) === null) {
                    appendRow(found, rowAt(this.seeds, seed));
                }
            }
            for (let e = this.incoming.first(at); e !== 0; e = this.incoming.next(e)) {
                search.follow(context, this.labels.at(e), this.incoming.target(e));
            }
        }
        return !witnessed && rowCount(found) === 0 ? null : move(found);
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
    if (kind.same(kindCallable) || (kind.same(kindRecord) && selection.contents.functions(type))) {
        return true;
    }
    const present = optionalPayload(program, type);
    return present !== null && program.types.kind(present).same(kindCallable);
}

class Scan {
    private table: mut<Table, table>;
    private neighbors: Graph;
    // One node per observed (parent, field). Only a field with a use
    // needs its suppliers, even if the same type occurs many times.
    private fields: PairIndex;
    private projected: Graph;
    private links: PairIndex;
    private versions: PairIndex;
    private installed: PairIndex;
    private aliases: Uint32Vector;
    private nextCall: uint32;

    constructor(table: mut<Table>) {
        this.neighbors = new Graph(table.space.count);
        this.projected = new Graph(table.space.count);
        this.fields = new PairIndex();
        this.links = new PairIndex();
        this.versions = new PairIndex();
        this.installed = new PairIndex();
        this.aliases = new Uint32Vector(0xffff_ffff);
        this.nextCall = 2;
        this.table = table;
    }

    private connect(this: mut<Scan>, from: uint32, to: uint32): void {
        this.links.insert(from, to, 0);
    }

    private node(this: mut<Scan>): uint32 {
        const next = this.table.incoming.count();
        this.table.incoming.addNode();
        this.table.starts.addNode();
        this.table.unknown.append(0);
        this.table.jobs.append(0);
        this.neighbors.addNode();
        this.projected.addNode();
        return next;
    }

    private field(this: mut<Scan>, parent: uint32, index: uint32): uint32 {
        const next = this.table.incoming.count();
        const previous = this.fields.insert(parent, index, next);
        return previous === null ? this.node() : previous;
    }

    private version(this: mut<Scan>, base: uint32, id: OperationId): uint32 {
        const prior = this.versions.insert(base, id.position, this.table.incoming.count());
        return prior === null ? this.node() : prior;
    }

    // Each read has its own set of definitions. Keep the union for a query
    // about a storage slot without a use site, never as an input to a read.
    private flow(this: mut<Scan>, program: Program, selection: SupplyScope, body: uint32): void {
        const code = selection.bodies.code(program, body);
        for (let i: uint32 = 0; i < code.writeCount(); i += 1) {
            const row = code.reachingWrite(i);
            if (!carries(program, selection, code.body.slot(row.slot).type)) {
                continue;
            }
            const base = this.table.space.at(body, row.slot);
            const all = this.table.all.insert(base, 0, this.table.incoming.count());
            const union = all === null ? this.node() : all;
            const prior = this.table.reads.insert(base, row.read.position, this.table.incoming.count());
            const read = prior === null ? this.node() : prior;
            const write = row.write;
            const from = write === null ? base : this.version(base, write);
            this.connect(from, read);
            this.connect(read, union);
            if (all === null) {
                this.neighbors.connect(base, union);
                this.neighbors.connect(union, base);
            }
        }
    }

    private project(this: mut<Scan>, from: uint32, row: uint32, label: uint32): void {
        const target = this.fields.valueAt(row);
        // A partial installation inherits its siblings, never the old field.
        if (this.installed.lookup(target, 0) !== null) {
            return;
        }
        const index = this.fields.rightAt(row);
        const source = this.field(from, index);
        this.links.insert(source, target, label);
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
                const label = this.links.valueAt(link);
                this.table.labels.append(label);
                link += 1;
                this.table.incoming.connect(to, from);
                this.neighbors.connect(from, to);
                this.neighbors.connect(to, from);
                for (let e = this.projected.first(to); e !== 0; e = this.projected.next(e)) {
                    const row = this.projected.target(e);
                    this.project(from, row, label);
                }
            } else {
                const parent = this.fields.leftAt(path);
                this.projected.connect(parent, path);
                for (let e = this.table.incoming.first(parent); e !== 0; e = this.table.incoming.next(e)) {
                    const from = this.table.incoming.target(e);
                    const label = this.table.labels.at(e);
                    this.project(from, path, label);
                }
                path += 1;
            }
        }
        // A mutable loan affects every read of the same installed value.
        for (let i: uint32 = 0; i < this.aliases.count(); i += 1) {
            const read = this.aliases.at(i);
            for (let e = this.table.incoming.first(read); e !== 0; e = this.table.incoming.next(e)) {
                this.table.unknown.replace(this.table.incoming.target(e), unresolved);
            }
        }
        // Parents are numbered before their descendants.
        for (let i: uint32 = 0; i < this.fields.count(); i += 1) {
            const unknown = this.table.unknown.at(this.fields.leftAt(i));
            const node = this.fields.valueAt(i);
            if (unknown !== 0 && this.table.unknown.at(node) !== unresolved) {
                this.table.unknown.replace(node, unknown);
            }
        }
        this.neighbors.spread(this.table.jobs);
    }

    private path(this: mut<Scan>, rows: BodyRows, base: uint32, id: PlaceId): uint32 | null {
        const place = rows.places.at(id);
        let node = base;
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

    private write(this: mut<Scan>, program: Program, selection: SupplyScope, site: Site, op: Write): void {
        const rows: borrow<BodyRows> = selection.bodies.code(program, site.body).body.rows;
        const place = rows.places.at(op.place);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return;
        }
        const base = this.table.space.at(site.body, root);
        const changing = this.table.all.lookup(base, 0) !== null;
        if (!changing && !carries(program, selection, place.type)) {
            return;
        }
        const node = changing ? this.version(base, site.id) : base;
        if (changing && place.steps.count !== 0) {
            const before = this.table.read(site.body, root, site.id);
            this.connect(before, node);
        }
        if (!carries(program, selection, place.type)) {
            return;
        }
        const to = this.path(rows, node, op.place);
        if (to !== null) {
            if (changing && to !== node) {
                this.installed.insert(to, 0, 0);
            }
            this.take(program, site, op.value, 0, to);
        }
    }

    private take(this: mut<Scan>, program: Program, site: Site, value: Taken, position: uint32, to: uint32): void {
        if (is<Id<Slot>>(value)) {
            const from = this.table.read(site.body, value, site.id);
            this.connect(from, to);
            return;
        }
        const target = namedFunction(program.rows, value);
        if (target === null) {
            this.table.unknown.replace(to, is<AbsentConstant>(program.value(value)) ? absent : unresolved);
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
            const source = this.table.read(site.body, slot, site.id);
            const capture = this.table.space.listed(program, selection.bodies, body, true, i);
            this.links.insert(source, capture, captured);
        }
    }

    private call(this: mut<Scan>, program: Program, selection: SupplyScope, site: Site, operation: Call): void {
        const label = this.nextCall;
        this.nextCall += 2;
        const native = externalOfTarget(operation.target);
        const target = bodyOfTarget(operation.target);
        for (let i: uint32 = 0; i < operation.inputs.count; i += 1) {
            const value = argument(selection.bodies.code(program, site.body).body.rows, operation, i);
            if (native !== null && is<Id<Slot>>(value)) {
                const bound = program.external(native).rules.input(i).bound;
                if (bound !== null && bound.same(boundReceiver)) {
                    const slot = this.table.read(site.body, value, site.id);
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
            // Keep two uses of the same actual distinct, including constants.
            const actual = this.node();
            this.take(program, site, value, i, actual);
            this.links.insert(actual, to, label);
        }
        const result = operation.result;
        if (
            result !== null &&
            carries(program, selection, selection.bodies.code(program, site.body).body.slot(result).type)
        ) {
            const to = this.table.space.at(site.body, result);
            if (target === null) {
                this.table.unknown.replace(to, unresolved);
            } else {
                const callee = is<Id<InstanceKey>>(target) ? target.position : selection.bodies.closure(target);
                const returned = this.table.space.result(program, selection.bodies, callee);
                this.links.insert(returned, to, label + 1);
            }
        }
    }

    private operation(this: mut<Scan>, program: Program, selection: SupplyScope, site: Site): void {
        const rows: borrow<BodyRows> = selection.bodies.code(program, site.body).body.rows;
        const instruction: borrow<OperationRow> = rows.operations.at(site.id);
        const operation = instruction.operation;
        if (is<ClosureBuild>(operation)) {
            this.build(program, selection, site, operation);
            return;
        }
        if (is<Call>(operation)) {
            this.call(program, selection, site, selection.index.call(site.body, site.id, operation));
            return;
        }
        if (is<Unpack>(operation)) {
            const from = this.table.read(site.body, operation.value, site.id);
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
            this.write(program, selection, site, operation);
            return;
        }
        const result = filled(rows, instruction.operation);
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
            const place = rows.places.at(source);
            const root = place.root;
            if (is<Id<Slot>>(root)) {
                const read = this.table.read(site.body, root, site.id);
                if (place.steps.count === 1) {
                    const step = rows.steps.at(rows.pool.at(place.steps, 0));
                    const type = rows.slots.at(root).type;
                    const present = optionalPayload(program, type);
                    if (
                        is<ArmStep>(step) &&
                        present !== null &&
                        present.same(step.type) &&
                        program.types.kind(step.type).same(kindCallable)
                    ) {
                        this.table.unknown.replace(to, payload);
                        if (is<Borrow>(operation) && operation.access.mutable()) {
                            this.table.unknown.replace(read, unresolved);
                            this.aliases.append(read);
                        }
                        this.connect(read, to);
                        return;
                    }
                }
                const from = this.path(rows, read, source);
                if (from !== null) {
                    if (is<Borrow>(operation) && operation.access.mutable()) {
                        this.table.unknown.replace(from, unresolved);
                        if (read !== this.table.space.at(site.body, root)) {
                            this.aliases.append(from);
                        }
                    }
                    this.connect(from, to);
                    return;
                }
            }
        }
        const input = functionInput(rows, operation);
        if (input === null) {
            this.table.unknown.replace(to, unresolved);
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
            this.table.unknown.replace(node, outsideCaller);
        }
    }

    // The registration callback runs in the caller. The remaining install
    // values and the frame callbacks belong to the driver across calls.
    private driver(
        this: mut<Scan>,
        program: Program,
        selection: SupplyScope,
        body: uint32,
        first: uint32,
        end: uint32,
    ): void {
        const inputs = selection.bodies.code(program, body).body.inputs;
        for (let i: uint32 = 0; i < inputs.count && i < end; i += 1) {
            const node = this.table.space.listed(program, selection.bodies, body, false, i);
            this.table.unknown.replace(node, i < first ? outsideCaller : retained);
        }
    }

    run(this: mut<Scan>, program: Program, selection: SupplyScope): void {
        for (let body: uint32 = 0; body < selection.bodies.count; body += 1) {
            if (!selection.index.body(body)) {
                continue;
            }
            this.flow(program, selection, body);
            if (selection.dispatch.indirectCaller(body)) {
                this.outside(program, selection, body);
            }
            if (body < selection.bodies.instances) {
                const instance = new Id<InstanceKey>(body);
                const driver = selection.index.driver;
                const frame = driver.frame;
                const install = driver.install;
                if (selection.index.entry(instance)) {
                    this.outside(program, selection, body);
                } else if (!selection.dispatch.indirectCaller(body)) {
                    if (frame !== null && frame.same(instance)) {
                        this.driver(program, selection, body, 0, 2);
                    }
                    if (install !== null && install.same(instance)) {
                        this.driver(program, selection, body, 1, 4);
                    }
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

    stored(program: Program, body: uint32, value: Taken, operation: OperationId | null): List<Supplier> | null {
        if (is<Id<Slot>>(value)) {
            const node =
                operation === null ? this.table.space.at(body, value) : this.table.read(body, value, operation);
            return this.table.gather(node, true);
        }
        if (is<AbsentConstant>(program.value(value))) {
            return createList<Supplier>();
        }
        return this.resolve(program, body, value, operation);
    }

    carriesJob(body: uint32, slot: SlotId): boolean {
        return this.table.jobs.at(this.table.space.at(body, slot)) !== 0;
    }

    resolve(program: Program, body: uint32, value: Taken, operation: OperationId | null): List<Supplier> | null {
        if (is<Id<Slot>>(value)) {
            return this.table.gather(this.table.read(body, value, operation), false);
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
    const position: uint32 = externalOfTarget(call.target) === null ? 0 : 1;
    const suppliers = graph.resolve(context.program, body, argument(rows, call, position), id);
    if (suppliers === null) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(suppliers); i += 1) {
        const supplier = rowAt(suppliers, i);
        if (executor.body(supplier.invocation(context.program, context.bodies))) {
            return true;
        }
    }
    return false;
}

export class Jobs {
    private sites: List<UseSite>;
    private choices: List<InstanceId | null>;
    // The failed deferred call, even if a driver request failed in the same round.
    issue: UseSite | null;
    missingWorker: boolean;

    constructor() {
        this.sites = createList<UseSite>();
        this.choices = createList<InstanceId | null>();
        this.issue = null;
        this.missingWorker = false;
    }

    defer(this: mut<Jobs>, context: Context, target: InstanceId, site: UseSite): boolean {
        const plain = context.program.rows.plainJob;
        if (plain === null || !plain.same(target)) {
            return false;
        }
        appendRow(this.sites, site);
        return true;
    }

    bounded(this: mut<Jobs>, site: UseSite): void {
        appendRow(this.sites, site);
    }

    count(): uint32 {
        return rowCount(this.choices);
    }
    site(at: uint32): UseSite {
        return rowAt(this.sites, at);
    }
    choice(at: uint32): InstanceId | null {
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
            const choice = this.choice(i);
            if (choice !== null) {
                index.choose(body, id, choice);
            }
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
            const site = this.site(i);
            if (site.body === null || site.operation === null) {
                throw new Error("Missing job input site");
            }
            const call = context.bodies.code(context.program, site.body).body.row(site.operation).operation;
            const bounded = is<Call>(call) && externalOfTarget(call.target) !== null;
            if (bounded && !needed) {
                appendRow<InstanceId | null>(this.choices, null);
                continue;
            }
            const rows: borrow<ProgramRows> = context.program.rows;
            const target = bounded ? rows.scopedJob : needed ? rows.freshJob : rows.plainJob;
            if (target === null) {
                this.issue = this.site(i);
                this.missingWorker = true;
                return;
            }
            appendRow<InstanceId | null>(this.choices, target);
        }
    }
}
