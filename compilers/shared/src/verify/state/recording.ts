import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Reason } from "../../core/bodies/ways.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../../platform/list.js";

// Provisional transfers build the relation. They cannot issue either
// findings or verification rows. A settled visit names its exact point.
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
        return new Recording(this.findings, this.facts, point, failedEnd, closing);
    }
    withoutFindings(): Recording {
        return new Recording(false, this.facts, this.point, this.failedEnd, this.closing);
    }
}

export const everything = new Recording(true, true, null, false, false);

// A waiting continuation and a close have distinct extents. A local jump
// can finish one while retaining the other. Zero is the body context.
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
        if ((protect === null) !== (reason === null) || (protect === null) !== (resume === null)) {
            throw new Error("Partial waiting continuation");
        }
        if (protect === null && closing === null) {
            throw new Error("Control frame without an extent");
        }
        this.protect = protect;
        this.reason = reason;
        this.resume = resume;
        this.outer = outer;
        this.closing = closing;
    }
}

// Points name only the local frame. A matching caller belongs to an
// incoming edge, never to the key of every point inside the subroutine.
export class Points {
    private contexts: List<ControlFrame>;
    private callers: PairIndex;
    private sites: PairIndex;
    private releases: PairIndex;
    readonly predecessors: boolean;
    private points: PairIndex;
    private incomingEdges: List<Uint32Vector>;
    private paths: PairIndex;
    private transfers: PairIndex;
    private edges: PairIndex;

    constructor(predecessors: boolean) {
        this.predecessors = predecessors;
        this.contexts = createList<ControlFrame>();
        this.callers = new PairIndex();
        this.sites = new PairIndex();
        this.releases = new PairIndex();
        this.points = new PairIndex();
        this.incomingEdges = createList<Uint32Vector>();
        this.paths = new PairIndex();
        this.transfers = new PairIndex();
        this.edges = new PairIndex();
    }

    point(this: mut<Points>, site: uint32, phase: uint32, frame: uint32): uint32 {
        const next = this.sites.count();
        const label = this.sites.insert(site, phase, next) ?? next;
        const position = this.points.count();
        const prior = this.points.insert(label, frame, position);
        if (prior !== null) {
            return prior;
        }
        if (this.predecessors) {
            appendRow(this.incomingEdges, new Uint32Vector(0xffff_ffff));
        }
        return position;
    }

    failure(this: mut<Points>, source: uint32, scope: uint32, frame: uint32): uint32 {
        const next = this.releases.count();
        const label = this.releases.insert(source, scope, next) ?? next;
        return this.point(label, failedEnd, frame);
    }

    // Zero for a replacement or a shortening, otherwise the leaving scope plus one.
    failureScope(point: uint32): uint32 {
        if (this.phase(point) !== failedEnd) {
            throw new Error("Expected a failing end");
        }
        return this.releases.rightAt(this.site(point));
    }

    binding(local: uint32, label: uint32): uint32 | null {
        return this.callers.lookup(local, label);
    }

    // The frame describes the local site. Its outer and resume fields
    // describe the first binding. Each matching edge carries its caller.
    context(this: mut<Points>, local: uint32, label: uint32, frame: ControlFrame): uint32 {
        const count = rowCount(this.contexts);
        if (frame.outer > count) {
            throw new Error("Control frame has no enclosing context");
        }
        const prior = this.callers.insert(local, label, count + 1);
        if (prior !== null) {
            return prior;
        }
        appendRow(this.contexts, frame);
        return count + 1;
    }

    hasFrames(): boolean {
        return rowCount(this.contexts) !== 0;
    }

    frameAt(index: uint32): ControlFrame {
        if (index === 0) {
            throw new Error("The body has no pending frame");
        }
        return rowAt(this.contexts, index - 1);
    }

    activeClose(frame: uint32): OperationId | null {
        let at = frame;
        while (at !== 0) {
            const row = this.frameAt(at);
            if (row.closing !== null) {
                return row.closing;
            }
            at = row.outer;
        }
        return null;
    }

    hasClosing(): boolean {
        for (let i: uint32 = 0; i < rowCount(this.contexts); i += 1) {
            if (rowAt(this.contexts, i).closing !== null) {
                return true;
            }
        }
        return false;
    }

    count(): uint32 {
        return this.points.count();
    }
    // The local site and phase have the same label in every caller frame.
    label(point: uint32): uint32 {
        return this.points.leftAt(point);
    }
    site(point: uint32): uint32 {
        return this.sites.leftAt(this.label(point));
    }
    phase(point: uint32): uint32 {
        return this.sites.rightAt(this.label(point));
    }

    // A resume names its caller point. Follow the chain to the transfer it saved.
    origin(point: uint32): uint32 {
        let from = point;
        while (this.phase(from) === resuming) {
            from = this.site(from);
        }
        return from;
    }

    frame(point: uint32): uint32 {
        return this.points.rightAt(point);
    }

    edge(this: mut<Points>, from: uint32, to: uint32, route: uint32, mate: uint32 | null): uint32 {
        if (!this.predecessors) {
            throw new Error("Unrecorded predecessors");
        }
        if (from >= this.count() || to >= this.count()) {
            throw new Error("Edge has no structural endpoint");
        }
        const path = this.paths.count();
        const link = this.paths.insert(from, to, path) ?? path;
        const next = this.transfers.count();
        const transfer = this.transfers.insert(route, mate === null ? 0 : mate + 1, next) ?? next;
        const position = this.edges.count();
        const prior = this.edges.insert(link, transfer, position);
        if (prior !== null) {
            return prior;
        }
        editRow(this.incomingEdges, to).append(position);
        return position;
    }

    // The operation installing its result on this edge, including a failed old end.
    definition(edge: uint32): OperationId | null {
        const from = this.from(edge);
        const destination = this.phase(this.to(edge));
        const phase = this.phase(from);
        if (phase === replacing || phase === shortening) {
            if (destination !== afterOperation && destination !== failedEnd) {
                return null;
            }
        } else if (destination !== afterOperation || phase !== beforeOperation || this.route(edge) !== completedRoute) {
            return null;
        }
        return new Id<OperationRow>(this.site(from));
    }

    incoming(point: uint32): uint32 {
        if (!this.predecessors) {
            throw new Error("Unrecorded predecessors");
        }
        return rowAt(this.incomingEdges, point).count();
    }
    predecessor(point: uint32, position: uint32): uint32 {
        return rowAt(this.incomingEdges, point).at(position);
    }
    from(edge: uint32): uint32 {
        return this.paths.leftAt(this.edges.leftAt(edge));
    }
    to(edge: uint32): uint32 {
        return this.paths.rightAt(this.edges.leftAt(edge));
    }
    route(edge: uint32): uint32 {
        return this.transfers.leftAt(this.edges.rightAt(edge));
    }

    mate(edge: uint32): uint32 | null {
        const stored = this.transfers.rightAt(this.edges.rightAt(edge));
        return stored === 0 ? null : stored - 1;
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
