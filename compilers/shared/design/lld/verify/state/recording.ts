/** [lld]
 * Owns: Whether a walk writes down findings, facts or both
 * Excludes: What they are
 */

import { design } from "../../design.js";
import type { Reason } from "../../core/bodies/ways.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";

export class Recording implements ImplicitlyCopyable {
    readonly findings: boolean;
    readonly facts: boolean;
    readonly point: uint32 | null;

    readonly failedEnd: boolean;
    readonly closing: boolean;

    constructor(findings: boolean, facts: boolean, point: uint32 | null, failedEnd: boolean, closing: boolean) {
        this.failedEnd = failedEnd;
        this.closing = closing;
        this.findings = findings;
        this.facts = facts;
        this.point = point;
    }

    at(point: uint32, failedEnd: boolean, closing: boolean): Recording {
        design();
    }
    withoutFindings(): Recording {
        design();
    }
}

export const everything = new Recording(true, true, null, false, false);

export class ControlFrame implements ImplicitlyCopyable {
    readonly protect: OperationId | null;
    readonly reason: Reason | null;
    readonly resume: uint32 | null;
    readonly outer: uint32;
    readonly closing: OperationId | null;

    constructor(
        protect: OperationId | null,
        reason: Reason | null,
        resume: uint32 | null,
        outer: uint32,
        closing: OperationId | null,
    ) {
        design();
    }
}

export class Points {
    readonly predecessors: boolean;

    constructor(predecessors: boolean) {
        design();
    }

    point(this: mut<Points>, site: uint32, phase: uint32, frame: uint32): uint32 {
        design();
    }

    failure(this: mut<Points>, source: uint32, scope: uint32, frame: uint32): uint32 {
        design();
    }

    failureScope(point: uint32): uint32 {
        design();
    }

    binding(local: uint32, label: uint32): uint32 | null {
        design();
    }

    context(this: mut<Points>, local: uint32, label: uint32, frame: ControlFrame): uint32 {
        design();
    }

    hasFrames(): boolean {
        design();
    }

    frameAt(index: uint32): ControlFrame {
        design();
    }

    /** [lld] Innermost active close, through the pending finalizers of the frame. */
    activeClose(frame: uint32): OperationId | null {
        design();
    }

    hasClosing(): boolean {
        design();
    }

    count(): uint32 {
        design();
    }
    label(point: uint32): uint32 {
        design();
    }
    site(point: uint32): uint32 {
        design();
    }
    phase(point: uint32): uint32 {
        design();
    }

    origin(point: uint32): uint32 {
        design();
    }

    frame(point: uint32): uint32 {
        design();
    }

    edge(this: mut<Points>, from: uint32, to: uint32, route: uint32, mate: uint32 | null): uint32 {
        design();
    }

    // The operation installing its result on this edge, including a failed old end.
    definition(edge: uint32): OperationId | null {
        design();
    }

    incoming(point: uint32): uint32 {
        design();
    }
    predecessor(point: uint32, position: uint32): uint32 {
        design();
    }
    from(edge: uint32): uint32 {
        design();
    }
    to(edge: uint32): uint32 {
        design();
    }
    route(edge: uint32): uint32 {
        design();
    }

    mate(edge: uint32): uint32 | null {
        design();
    }
}

export const beforeOperation: uint32 = 0;
export const afterOperation: uint32 = 1;
export const enteringBody: uint32 = 2;
export const leavingBody: uint32 = 3;
export const emptyBlock: uint32 = 4;
export const replacing: uint32 = 5;
export const shortening: uint32 = 6;
export const suspended: uint32 = 7;
export const failedEnd: uint32 = 8;
export const resuming: uint32 = 9;
export const departing: uint32 = 10;

export const completedRoute: uint32 = 0;
export const failedRoute: uint32 = 1;
export const closedRoute: uint32 = 2;
export const leftRoute: uint32 = 3;
export const yesRoute: uint32 = 4;
export const noRoute: uint32 = 5;
export const endedRoute: uint32 = 6;
