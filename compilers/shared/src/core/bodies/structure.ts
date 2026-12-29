import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";

export class BodyStamp implements ImplicitlyCopyable {
    readonly serial: uint32;

    constructor(serial: uint32) {
        this.serial = serial;
    }
}

export class BodyStamps {
    private serial: uint32;

    constructor() {
        this.serial = 0;
    }

    next(this: mut<BodyStamps>): BodyStamp {
        if (this.serial === 0xffff_ffff) {
            throw new Error("Body stamp space exhausted");
        }
        this.serial += 1;
        return new BodyStamp(this.serial);
    }
}

export class StatementRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

export class ExpressionRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

export class BindingRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

export class ScopeRef implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        this.owner = owner;
        this.position = position;
    }
}

export type Occurrence = StatementRef | ExpressionRef;

export function sameNode(left: Occurrence, right: Occurrence): boolean {
    if (is<StatementRef>(left)) {
        return is<StatementRef>(right) && left.owner.serial === right.owner.serial && left.position === right.position;
    }
    return is<ExpressionRef>(right) && left.owner.serial === right.owner.serial && left.position === right.position;
}

export class Point implements ImplicitlyCopyable {
    readonly node: Occurrence;
    readonly phase: uint32;

    constructor(node: Occurrence, phase: uint32) {
        this.node = node;
        this.phase = phase;
    }
}

export function samePoint(left: Point, right: Point): boolean {
    return left.phase === right.phase && sameNode(left.node, right.node);
}

export class Enter implements ImplicitlyCopyable {}

export class SelectPlace implements ImplicitlyCopyable {}

export class Observe implements ImplicitlyCopyable {}

export class Check implements ImplicitlyCopyable {}

export class Convert implements ImplicitlyCopyable {}

export class Acquire implements ImplicitlyCopyable {}

export class Activate implements ImplicitlyCopyable {}

export class Handoff implements ImplicitlyCopyable {}

export class Invoke implements ImplicitlyCopyable {}

export class Install implements ImplicitlyCopyable {}

export class Test implements ImplicitlyCopyable {}

export class Request implements ImplicitlyCopyable {}

export class Deliver implements ImplicitlyCopyable {}

export class Suspend implements ImplicitlyCopyable {}

export class Resume implements ImplicitlyCopyable {}

export class Close implements ImplicitlyCopyable {}

export class Leave implements ImplicitlyCopyable {}

export class Complete implements ImplicitlyCopyable {}

export class ProofOnly implements ImplicitlyCopyable {}

export type Phase =
    | Enter
    | SelectPlace
    | Observe
    | Check
    | Convert
    | Acquire
    | Activate
    | Handoff
    | Invoke
    | Install
    | Test
    | Request
    | Deliver
    | Suspend
    | Resume
    | Close
    | Leave
    | Complete
    | ProofOnly;
