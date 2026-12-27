import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt } from "../../platform/list.js";

// Provisional transfers build the relation. They cannot issue either
// findings or verification rows. A settled visit names its exact point.
export class Recording implements ImplicitlyCopyable {
    readonly findings: boolean;
    readonly facts: boolean;
    readonly point: uint32 | null;

    constructor(findings: boolean, facts: boolean, point: uint32 | null) {
        this.findings = findings;
        this.facts = facts;
        this.point = point;
    }

    at(point: uint32): Recording { return new Recording(this.findings, this.facts, point); }
    withoutFacts(): Recording { return new Recording(this.findings, false, this.point); }
    withoutFindings(): Recording { return new Recording(false, this.facts, this.point); }
}

export const everything = new Recording(true, true, null);
export const nothing = new Recording(false, false, null);

// Points name only the local frame. A matching caller belongs to an
// incoming edge, never to the key of every point inside the subroutine.
export class Points {
    private sites: PairIndex;
    private points: PairIndex;
    private incomingEdges: List<Uint32Vector>;
    private paths: PairIndex;
    private transfers: PairIndex;
    private edges: PairIndex;

    constructor() {
        this.sites = new PairIndex();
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
        if (prior !== null) return prior;
        appendRow(this.incomingEdges, new Uint32Vector(0xffff_ffff));
        return position;
    }

    count(): uint32 { return this.points.count(); }
    site(point: uint32): uint32 { return this.sites.leftAt(this.points.leftAt(point)); }
    phase(point: uint32): uint32 { return this.sites.rightAt(this.points.leftAt(point)); }
    frame(point: uint32): uint32 { return this.points.rightAt(point); }

    edge(this: mut<Points>, from: uint32, to: uint32, route: uint32, mate: uint32 | null): uint32 {
        if (from >= this.count() || to >= this.count()) throw new Error("Edge has no structural endpoint");
        const path = this.paths.count();
        const link = this.paths.insert(from, to, path) ?? path;
        const next = this.transfers.count();
        const transfer = this.transfers.insert(route, mate === null ? 0 : mate + 1, next) ?? next;
        const position = this.edges.count();
        const prior = this.edges.insert(link, transfer, position);
        if (prior !== null) return prior;
        editRow(this.incomingEdges, to).append(position);
        return position;
    }

    incoming(point: uint32): uint32 { return rowAt(this.incomingEdges, point).count(); }
    predecessor(point: uint32, position: uint32): uint32 { return rowAt(this.incomingEdges, point).at(position); }
    from(edge: uint32): uint32 { return this.paths.leftAt(this.edges.leftAt(edge)); }
    to(edge: uint32): uint32 { return this.paths.rightAt(this.edges.leftAt(edge)); }
    route(edge: uint32): uint32 { return this.transfers.leftAt(this.edges.rightAt(edge)); }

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

export const completedRoute: uint32 = 0;
export const failedRoute: uint32 = 1;
export const closedRoute: uint32 = 2;
export const leftRoute: uint32 = 3;
export const yesRoute: uint32 = 4;
export const noRoute: uint32 = 5;
export const endedRoute: uint32 = 6;
