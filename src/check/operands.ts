import { IdList } from "../base/id-list.js";
import { type NodeList } from "../syntax/node.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import { move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { ResultMode } from "../types/origins.js";
import type { BranchOutcome } from "./control.js";
import type { OperandExit } from "./operand-exits.js";
import type { PlaceId } from "./places.js";

class Access implements ImplicitlyCopyable {
    private readonly mode: uint32;

    constructor(mode: uint32) {
        if (mode > 8) throw new Error("Unknown operand access");
        this.mode = mode;
    }

    same(other: Access): boolean { return this.mode === other.mode; }
    exclusive(): boolean {
        return this.same(transferAccess) || this.same(mutAccess) || this.same(moveAccess) || this.same(storeAccess);
    }
    transferred(): boolean { return this.same(transferAccess) || this.same(ownedAccess); }
}

export type { Access };

export const invokeAccess = new Access(0);
export const evaluateAccess = new Access(1);
export const readAccess = new Access(2);
export const mutAccess = new Access(3);
export const ownedAccess = new Access(4);
export const moveAccess = new Access(5);
export const transferAccess = new Access(6);
export const addressAccess = new Access(7);
export const storeAccess = new Access(8);

export class ProjectionId implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
}

export class Delivery implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly position: uint32;

    constructor(site: NodeId, position: uint32) {
        this.position = position;
        this.site = site;
    }
}

export class Operand implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly access: Access;
    readonly required: TypeId | null;
    readonly origin: NodeId | null;
    readonly delivery: Delivery | null;
    readonly suffix: ProjectionId | null;
    readonly presentOnly: boolean;

    constructor(site: NodeId, access: Access, required: TypeId | null, origin: NodeId | null,
        delivery: Delivery | null, suffix: ProjectionId | null, presentOnly: boolean) {
        this.presentOnly = presentOnly;
        this.delivery = delivery;
        this.suffix = suffix;
        this.site = site;
        this.access = access;
        this.required = required;
        this.origin = origin;
    }

    static direct(site: NodeId, access: Access): Operand {
        return new Operand(site, access, null, null, null, null, false);
    }
}

export class Release implements ImplicitlyCopyable {
    readonly mark: uint32;
    readonly prepared: uint32;

    constructor(mark: uint32, prepared: uint32) {
        this.mark = mark;
        this.prepared = prepared;
    }
}

export class Selection implements ImplicitlyCopyable {
    readonly operand: Operand;
    readonly place: PlaceId;
    readonly region: uint32 | null;

    constructor(operand: Operand, place: PlaceId, region: uint32 | null) {
        this.operand = operand;
        this.place = place;
        this.region = region;
    }
}

export class Result implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly type: TypeId;
    readonly access: ResultMode;
    readonly delivery: Delivery | null;
    readonly suffix: ProjectionId | null;

    constructor(node: NodeId, type: TypeId, access: ResultMode, delivery: Delivery | null, suffix: ProjectionId | null) {
        this.node = node;
        this.type = type;
        this.access = access;
        this.delivery = delivery;
        this.suffix = suffix;
    }
}

export class Handoff implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly signature: TypeId;

    constructor(node: NodeId, signature: TypeId) {
        this.node = node;
        this.signature = signature;
    }
}

class Arms implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly left: boolean;
    readonly right: boolean;

    constructor(node: NodeId, outcome: BranchOutcome) {
        this.node = node;
        this.left = outcome.first;
        this.right = outcome.second;
    }
}

class Point implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) {
        if (position > 10) throw new Error("Unknown access operation");
        this.position = position;
    }

    same(other: Point): boolean { return this.position === other.position; }
}

export const visitOperand = new Point(0);
export const releaseGrants = new Point(1);
export const deliverGrants = new Point(2);
export const acquireSelection = new Point(3);
export const acquireResult = new Point(4);
export const recordTransfer = new Point(5);
export const retainOperand = new Point(6);
export const completeExit = new Point(7);
export const openArms = new Point(8);
export const changeArm = new Point(9);
export const joinArms = new Point(10);

export class Schedule {
    private order: List<Point>;
    private operands: List<Operand>;
    private releases: List<Release> | null;
    private deliveries: List<Delivery> | null;
    private selections: List<Selection> | null;
    private results: List<Result> | null;
    private handoffs: List<Handoff> | null;
    private prepared: NodeList | null;
    private exits: List<OperandExit> | null;
    private branches: List<Arms> | null;

    constructor() {
        this.order = createList<Point>();
        this.operands = createList<Operand>();
        this.releases = null;
        this.deliveries = null;
        this.selections = null;
        this.results = null;
        this.handoffs = null;
        this.prepared = null;
        this.exits = null;
        this.branches = null;
    }

    next(): Point | null {
        const count = rowCount(this.order);
        return count === 0 ? null : rowAt(this.order, count - 1);
    }

    private advance(this: mut<Schedule>, point: Point): void {
        if (!popRow(this.order).same(point)) throw new Error("Wrong operand continuation");
    }

    operand(this: mut<Schedule>, input: Operand): void {
        appendRow(this.order, visitOperand);
        appendRow(this.operands, input);
    }

    takeOperand(this: mut<Schedule>): Operand {
        this.advance(visitOperand);
        return popRow(this.operands);
    }

    release(this: mut<Schedule>, value: Release): void {
        if (this.releases === null) this.releases = createList<Release>();
        appendRow(this.order, releaseGrants);
        appendRow(this.releases, value);
    }

    takeRelease(this: mut<Schedule>): Release {
        this.advance(releaseGrants);
        if (this.releases === null) throw new Error("Missing scheduled release");
        return popRow(this.releases);
    }

    deliver(this: mut<Schedule>, value: Delivery): void {
        if (this.deliveries === null) this.deliveries = createList<Delivery>();
        appendRow(this.order, deliverGrants);
        appendRow(this.deliveries, value);
    }

    takeDelivery(this: mut<Schedule>): Delivery {
        this.advance(deliverGrants);
        if (this.deliveries === null) throw new Error("Missing scheduled deliver");
        return popRow(this.deliveries);
    }

    select(this: mut<Schedule>, value: Selection): void {
        if (this.selections === null) this.selections = createList<Selection>();
        appendRow(this.order, acquireSelection);
        appendRow(this.selections, value);
    }

    takeSelection(this: mut<Schedule>): Selection {
        this.advance(acquireSelection);
        if (this.selections === null) throw new Error("Missing scheduled select");
        return popRow(this.selections);
    }

    result(this: mut<Schedule>, value: Result): void {
        if (this.results === null) this.results = createList<Result>();
        appendRow(this.order, acquireResult);
        appendRow(this.results, value);
    }

    takeResult(this: mut<Schedule>): Result {
        this.advance(acquireResult);
        if (this.results === null) throw new Error("Missing scheduled result");
        return popRow(this.results);
    }

    handoff(this: mut<Schedule>, value: Handoff): void {
        if (this.handoffs === null) this.handoffs = createList<Handoff>();
        appendRow(this.order, recordTransfer);
        appendRow(this.handoffs, value);
    }

    takeHandoff(this: mut<Schedule>): Handoff {
        this.advance(recordTransfer);
        if (this.handoffs === null) throw new Error("Missing scheduled handoff");
        return popRow(this.handoffs);
    }

    exit(this: mut<Schedule>, value: owned<OperandExit>): void {
        if (this.exits === null) this.exits = createList<OperandExit>();
        appendRow(this.order, completeExit);
        appendRow(this.exits, move(value));
    }

    takeExit(this: mut<Schedule>): OperandExit {
        this.advance(completeExit);
        if (this.exits === null) throw new Error("Missing scheduled exit");
        return popRow(this.exits);
    }

    prepare(this: mut<Schedule>, node: NodeId): void {
        if (this.prepared === null) this.prepared = new IdList<Node>();
        appendRow(this.order, retainOperand);
        this.prepared.append(node);
    }

    takePrepared(this: mut<Schedule>): NodeId {
        this.advance(retainOperand);
        if (this.prepared === null) throw new Error("Missing prepared operand");
        return this.prepared.pop();
    }

    arms(this: mut<Schedule>, node: NodeId, outcome: BranchOutcome, left: Operand, right: Operand, ternary: boolean): void {
        if (this.branches === null) this.branches = createList<Arms>();
        appendRow(this.branches, new Arms(node, outcome));
        appendRow(this.order, joinArms);
        this.operand(right);
        appendRow(this.order, changeArm);
        if (ternary) this.operand(left);
        appendRow(this.order, openArms);
        if (!ternary) this.operand(left);
    }

    branch(this: mut<Schedule>): Arms {
        const point = popRow(this.order);
        if (this.branches === null || rowCount(this.branches) === 0) throw new Error("Missing operand branch");
        if (point.same(joinArms)) return popRow(this.branches);
        if (!point.same(openArms) && !point.same(changeArm)) throw new Error("Wrong operand branch");
        return rowAt(this.branches, rowCount(this.branches) - 1);
    }
}
