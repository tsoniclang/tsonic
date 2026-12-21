import type { BodyBuilder } from "../check/contexts.js";
import type { Capture, CapturePlan } from "../check/environment.js";
import { CaptureId, type NodeId } from "../model/ids.js";
import { NodeList } from "../model/id-lists.js";
import type { Reports } from "../model/issues.js";
import type { EvaluationSite } from "../model/limits.js";
import { type borrow, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { aggregate, Callable, Location, readStored, type RuntimeValue, type SlotOwner, type Stored,
    storedLocation, takeStored } from "../types/value.js";
import type { CallId, Calls } from "./slots.js";
import { decision, type Frame } from "./frame.js";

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

export class CaptureStore implements SlotOwner {
    private path: NodeList | null;
    private creations: List<Creation>;
    private cells: List<Cell>;

    constructor() {
        this.path = null;
        this.creations = createList<Creation>();
        this.cells = createList<Cell>();
    }

    create(this: mut<CaptureStore>, site: NodeId, count: uint32): CaptureId {
        const id = new CaptureId(rowCount(this.creations));
        appendRow(this.creations, new Creation(site, count));
        return id;
    }

    plan(builder: BodyBuilder, id: CaptureId): borrow<CapturePlan> {
        const action = builder.action(rowAt(this.creations, id.index()).site);
        if (action === null || action.kind !== "Closure" || action.captures === null) throw new Error("Missing checked capture plan");
        return action.captures;
    }

    count(id: CaptureId): uint32 { return rowAt(this.creations, id.index()).positions.count(); }

    acquire(this: mut<CaptureStore>, id: CaptureId, moving: boolean, writes: boolean, source: owned<Location | RuntimeValue>): void {
        let value: RuntimeValue | Location;
        let address = storedLocation(source);
        if (address === null) {
            if (moving || writes) throw new Error("Non-reading static capture");
            value = source;
        } else if (moving) {
            const moved = address.take();
            if (moved === null) throw new Error("Missing moved capture");
            value = moved;
        } else value = source;
        const position = rowCount(this.cells);
        appendRow(this.cells, new Cell(moving, value));
        editRow(this.creations, id.index()).positions.append(position);
    }

    address(id: CaptureId, slot: uint32): Location {
        const position = rowAt(this.creations, id.index()).positions.at(slot);
        const value = rowAt(this.cells, position).value;
        return storedLocation(value) ?? new Location(this, position);
    }

    withdraw(this: mut<CaptureStore>, id: CaptureId, slot: uint32): RuntimeValue | null {
        const position = rowAt(this.creations, id.index()).positions.at(slot);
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
        if (storedLocation(value) !== null) throw new Error("Indirect capture");
        return readStored(value);
    }

    write(this: mut<CaptureStore>, position: uint32, value: owned<Stored>, retain: boolean): void {
        let cell = editRow(this.cells, position);
        if (!cell.moving || retain || storedLocation(value) !== null) throw new Error("Invalid capture write");
        cell.value = value;
    }

    trace(this: mut<CaptureStore>, syntax: Syntax, capture: Capture, site: EvaluationSite, reports: mut<Reports>): NodeId | null {
        let node = capture.site;
        if (this.path !== null) this.path.truncate(0);
        for (let index: uint32 = 0; index < capture.depth; index += 1) {
            if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return null;
            if (this.path === null) this.path = new NodeList();
            this.path.append(node);
            node = syntax.ungroup(syntax.child(node, 0));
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
    const plan = outer === null ? null : calls.captures.plan(builder, outer);
    const inherited = plan === null ? null : plan.position(node);
    const skip = inherited === null || plan === null ? 0 : plan.at(inherited).depth;
    if (skip > capture.depth) throw new Error("Capture exceeds outer prefix");
    let place = inherited === null || outer === null ? owner.address(decision(builder, node))
        : calls.captures.address(outer, inherited);
    for (let rest = capture.depth - skip; rest > 0; rest -= 1) {
        if (!reports.admitOperation(site)) return null;
        const value = aggregate(place.read());
        const step = decision(builder, calls.captures.projection(rest - 1));
        if (value === null) throw new Error("Missing capture owner");
        if (step.kind === "FieldRead" || step.kind === "FieldPlace" || step.kind === "FieldCopy") {
            if (value.fields === null) throw new Error("Missing captured field");
            place = value.address(builder.bindings.fieldPosition(value.fields.declaration, step.field));
        } else if ((step.kind === "IndexRead" || step.kind === "IndexCopy" || step.kind === "IndexPlace")
            && step.index !== null) {
            if (step.index >= value.count) throw new Error("Unvalidated fixed index");
            if (value.fill !== null && !reports.admitEvaluationBytes(site, 32)) return null;
            place = value.address(step.index);
        } else throw new Error("Missing retained projection");
    }
    return place;
}

function create(syntax: Syntax, builder: BodyBuilder, types: Types,
    calls: mut<Calls>, frame: Frame, reports: mut<Reports>): Callable | null {
    const action = decision(builder, frame.node);
    const type = frame.specialization === null ? action.type : builder.instances.request(frame.specialization).type(types, action.type);
    if (!reports.admitEvaluationBytes(frame.site, 16)) return null;
    if (action.kind === "FunctionValue") return new Callable(type, frame.node, null, null);
    if (action.kind !== "Closure") throw new Error("Missing closure");
    const creator = frame.specialization;
    if (action.captures === null || action.captures.count() === 0) return new Callable(type, frame.node, creator, null);
    if (!reports.admitEvaluationBytes(frame.site, 32)) return null;
    if (calls.captures === null) calls.captures = new CaptureStore();
    const key = calls.captures.create(frame.node, action.captures.count());
    const owner = frame.environment;
    for (let slot: uint32 = 0; owner !== null && slot < action.captures.count(); slot += 1) {
        if (!reports.admitOperation(frame.site) || !reports.admitEvaluationBytes(frame.site, 32)) return null;
        const capture = action.captures.at(slot);
        const node = calls.captures.trace(syntax, capture, frame.site, reports);
        if (node === null) return null;
        const place = root(calls, builder, node, capture, owner, frame.site, reports);
        if (place === null) return null;
        calls.captures.acquire(key, action.moving, capture.writes, place);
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
    const action = decision(builder, frame.node);
    if (action.kind !== "Closure" || action.captures === null) throw new Error("Missing capture plan");
    const plan = action.captures;
    if (frame.next !== 0) {
        const writes = plan.at(frame.next - 1).writes;
        calls.captures.acquire(key, action.moving, writes, frame.takeCapture());
    }
    if (frame.next === plan.count()) return true;
    if (!reports.admitOperation(frame.site) || !reports.admitEvaluationBytes(frame.site, 32)) return false;
    const capture = plan.at(frame.next);
    if (action.moving || capture.writes || capture.depth !== 0) return false;
    const use = decision(builder, capture.site);
    return use.kind === "LocalRead" || use.kind === "LocalCopy";
}
