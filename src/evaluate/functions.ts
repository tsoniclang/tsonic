import { legacyUngroup } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { actClosure, actFieldCopy, actFieldPlace, actFieldRead, actFunctionValue, actIndexCopy, actIndexPlace,
    actIndexRead, actLocalCopy, actLocalRead } from "../check/action-kinds.js";
import type { BodyBuilder } from "../check/contexts.js";
import type { Capture, CapturePlan } from "../check/environment.js";
import { type CaptureId, type CaptureDomain } from "../base/ids.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { type NodeList } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import type { EvaluationSite } from "../diagnostics/trail.js";
import { type borrow, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { Callable, Location, aggregate, direct, indirect, isLocation, readDirect, storedLocation, takeStored,
    type Aggregate, type CallId, type RuntimeValue, type Slot, type Stored } from "../types/value.js";
import type { Calls } from "./slots.js";
import type { Frame } from "./frame.js";

class Creation {
    readonly site: NodeId;
    positions: Uint32Vector;

    constructor(site: NodeId, count: uint32) {
        this.site = site;
        this.positions = new Uint32Vector(count);
    }
}

class Cell {
    readonly moving: boolean;
    value: Stored;

    constructor(moving: boolean, value: owned<Stored>) {
        this.moving = moving;
        this.value = value;
    }
}

export class CaptureStore {
    private path: NodeList | null;
    private creations: List<Creation>;
    private cells: List<Cell>;

    constructor() {
        this.path = null;
        this.creations = createList<Creation>();
        this.cells = createList<Cell>();
    }

    create(this: mut<CaptureStore>, site: NodeId, count: uint32): CaptureId {
        const id = new Id<CaptureDomain>(rowCount(this.creations));
        appendRow(this.creations, new Creation(site, count));
        return id;
    }

    site(id: CaptureId): NodeId { return rowAt(this.creations, id.position).site; }

    count(id: CaptureId): uint32 { return rowAt(this.creations, id.position).positions.count(); }

    acquire(this: mut<CaptureStore>, id: CaptureId, moving: boolean, value: owned<Slot>): void {
        const position = rowCount(this.cells);
        appendRow(this.cells, new Cell(moving, value));
        editRow(this.creations, id.position).positions.append(position);
    }

    address(id: CaptureId, slot: uint32): Location {
        const position = rowAt(this.creations, id.position).positions.at(slot);
        const value = rowAt(this.cells, position).value;
        return storedLocation(value) ?? Location.capture(position);
    }

    withdraw(this: mut<CaptureStore>, id: CaptureId, slot: uint32): RuntimeValue | null {
        const position = rowAt(this.creations, id.position).positions.at(slot);
        return this.take(position);
    }

    take(this: mut<CaptureStore>, position: uint32): RuntimeValue | null {
        let cell = editRow(this.cells, position);
        if (!cell.moving) return null;
        const value = cell.value;
        cell.value = null;
        return takeStored(value);
    }

    read(position: uint32): RuntimeValue | null {
        const value = rowAt(this.cells, position).value;
        return readDirect(value);
    }

    write(this: mut<CaptureStore>, position: uint32, value: owned<Stored>, retain: boolean): void {
        let cell = editRow(this.cells, position);
        if (!cell.moving || retain || isLocation(value)) throw new Error("Invalid capture write");
        cell.value = value;
    }

    trace(this: mut<CaptureStore>, syntax: Syntax, capture: Capture, site: EvaluationSite, reports: mut<Reports>): NodeId | null {
        let node = capture.site;
        if (this.path !== null) this.path.truncate(0);
        for (let index: uint32 = 0; index < capture.depth; index += 1) {
            if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return null;
            if (this.path === null) this.path = new IdList<Node>();
            this.path.append(node);
            node = legacyUngroup(syntax, syntax.child(node, 0));
        }
        return node;
    }

    projection(position: uint32): NodeId {
        if (this.path === null) throw new Error("Missing capture path");
        return this.path.at(position);
    }
}

function root(calls: Calls, builder: BodyBuilder, node: NodeId, capture: Capture, enclosing: CallId,
    site: EvaluationSite, reports: mut<Reports>): Location | null {
    const owner = calls.at(enclosing);
    const outer = owner.captures;
    if (calls.captures === null) throw new Error("Missing capture store");
    let inherited: uint32 | null = null;
    let skip: uint32 = 0;
    if (outer !== null) {
        const plan = builder.capturePlan(calls.captures.site(outer));
        inherited = plan.position(node);
        if (inherited !== null) skip = plan.at(inherited).depth;
    }
    if (skip > capture.depth) throw new Error("Capture exceeds outer prefix");
    let place = inherited === null || outer === null ? owner.address(builder.output.ops, builder.decision(node))
        : calls.captures.address(outer, inherited);
    for (let rest = capture.depth - skip; rest > 0; rest -= 1) {
        if (!reports.admitOperation(site)) return null;
        const id = aggregate(calls.readAt(builder.output.constants, place));
        if (id === null) throw new Error("Missing capture owner");
        const value: borrow<Aggregate> = id.published ? builder.output.constants.at(id) : calls.products.at(id);
        const step = builder.decision(calls.captures.projection(rest - 1));
        let position: uint32;
        if (step.kind.same(actFieldRead) || step.kind.same(actFieldPlace) || step.kind.same(actFieldCopy)) {
            if (value.fields === null) throw new Error("Missing captured field");
            position = builder.bindings.fieldPosition(value.fields.declaration, builder.output.ops.field.get(step).field);
        } else if (step.kind.same(actIndexRead) || step.kind.same(actIndexCopy) || step.kind.same(actIndexPlace)) {
            const index = builder.output.ops.index.get(step).index;
            if (index === null || index >= value.count) throw new Error("Unvalidated fixed index");
            if (value.fill !== null && !reports.admitEvaluationBytes(site, 32)) return null;
            position = index;
        } else throw new Error("Missing retained projection");
        place = value.binding(position) ?? Location.element(id, position);
    }
    return place;
}

function create(syntax: Syntax, builder: BodyBuilder, types: Types,
    calls: mut<Calls>, frame: Frame, reports: mut<Reports>): Callable | null {
    const action = builder.decision(frame.node);
    const type = frame.specialization === null ? action.type : builder.output.instances.request(frame.specialization).type(types, action.type);
    if (!reports.admitEvaluationBytes(frame.site, 16)) return null;
    if (action.kind.same(actFunctionValue)) return new Callable(type, frame.node, null, null);
    if (!action.kind.same(actClosure)) throw new Error("Missing closure");
    const creator = frame.specialization;
    const plan: borrow<CapturePlan | null> = builder.output.ops.closure.get(action).captures;
    if (plan === null || plan.count() === 0) return new Callable(type, frame.node, creator, null);
    if (!reports.admitEvaluationBytes(frame.site, 32)) return null;
    if (calls.captures === null) calls.captures = new CaptureStore();
    const key = calls.captures.create(frame.node, plan.count());
    const owner = frame.environment;
    for (let slot: uint32 = 0; owner !== null && slot < plan.count(); slot += 1) {
        if (!reports.admitOperation(frame.site) || !reports.admitEvaluationBytes(frame.site, 32)) return null;
        const capture = plan.at(slot);
        const node = calls.captures.trace(syntax, capture, frame.site, reports);
        if (node === null) return null;
        const place = root(calls, builder, node, capture, owner, frame.site, reports);
        if (place === null) return null;
        if (builder.output.ops.closure.get(action).moving) {
            const moved = calls.take(place);
            if (moved === null || calls.captures === null) throw new Error("Missing moved capture");
            calls.captures.acquire(key, true, direct(moved));
        } else calls.captures.acquire(key, false, indirect(place));
    }
    return new Callable(type, frame.node, creator, key);
}

export function prepareCallable(syntax: Syntax, builder: BodyBuilder, types: Types,
    calls: mut<Calls>, frame: mut<Frame>, reports: mut<Reports>): boolean {
    if (frame.callable === null) {
        frame.callable = create(syntax, builder, types, calls, frame, reports);
        if (frame.callable === null) return false;
    }
    const key = frame.callable.environment;
    if (frame.environment !== null || key === null) return true;
    if (calls.captures === null) throw new Error("Missing capture storage");
    const action = builder.decision(frame.node);
    const plan: borrow<CapturePlan> = builder.capturePlan(frame.node);
    if (frame.next !== 0) {
        if (builder.output.ops.closure.get(action).moving || plan.at(frame.next - 1).writes) throw new Error("Non-reading static capture");
        calls.captures.acquire(key, false, direct(frame.takeCapture()));
    }
    if (frame.next === plan.count()) return true;
    if (!reports.admitOperation(frame.site) || !reports.admitEvaluationBytes(frame.site, 32)) return false;
    const capture = plan.at(frame.next);
    if (builder.output.ops.closure.get(action).moving || capture.writes || capture.depth !== 0) return false;
    const use = builder.decision(capture.site);
    return use.kind.same(actLocalRead) || use.kind.same(actLocalCopy);
}
