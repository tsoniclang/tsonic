import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Edge, wayFailed } from "@core/bodies/edge";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import { Call } from "@core/operations/call";
import type { ExternalKey } from "@core/storage/key";
import { FailedEnd, Finalizer, Handler, Possible, type RouteId, type Start, type Waiting } from "@core/bodies/release";
import { ClosingBody } from "@core/bodies/ways";
import type { OperationId } from "@core/operations/operation";
import { is, type mut, type uint32 } from "@platform/core";

// Only an actual binding narrows an external call's entry failure bound.
// The effect of awaiting its result is a separate checked operation.
export class NativeCalls {
    nonraising: Uint32Vector;

    constructor(count: uint32) {
        this.nonraising = zeros(count);
    }

    fails(program: Program, selection: Selection, body: uint32, id: OperationId): boolean {
        if (!selection.failures.operation(program, body, id)) {
            return false;
        }
        const code = selection.bodies.code(program, body);
        const operation = code.body.row(id).operation;
        if (!is<Call>(operation)) {
            return true;
        }
        const target = selection.index.target(body, id, operation);
        return !is<Id<ExternalKey>>(target) || this.nonraising.at(target.position) === 0;
    }
}

// Mojo diagnoses an except without a throwing path. Collect the actual handler destinations,
// including an empty catch and one reached only from a failed end or a resumed finalizer.
export class Handlers {
    private marks: Uint32Vector;
    private failedCloses: Uint32Vector;

    constructor(program: Program, calls: NativeCalls, selection: Selection, body: uint32) {
        const code = selection.bodies.code(program, body);
        this.marks = zeros(code.body.operationCount());
        this.failedCloses = zeros(0);
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const answer = code.answer(id);
            if (!is<Possible>(answer)) {
                continue;
            }
            const site = code.start(id).site;
            if (is<Edge>(site) && site.way.same(wayFailed) && !calls.fails(program, selection, body, site.operation)) {
                continue;
            }
            this.destination(code, answer.route);
            const closing = code.start(id).closing;
            if (closing === null) {
                continue;
            }
            // A failed end already sets the bypass at its own raise. Only
            // a failure deferred through a finalizer can escape it later.
            const route = code.route(answer.route);
            if (is<FailedEnd>(site) && !is<Finalizer>(route.to)) {
                continue;
            }
            const reason = route.reason;
            if (!is<ClosingBody>(reason) || reason.error === null) {
                continue;
            }
            if (this.failedCloses.count() === 0) {
                this.failedCloses = zeros(code.body.operationCount());
            }
            this.failedCloses.replace(code.closing(closing).point.position, 1);
        }
        for (let i: uint32 = 0; i < code.waitingCount(); i += 1) {
            this.destination(code, code.waiting(new Id<Waiting>(i)).resume);
        }
    }

    private destination(this: mut<Handlers>, code: Verified, route: RouteId): void {
        const to = code.route(route).to;
        if (is<Handler>(to)) {
            this.marks.replace(to.protect.position, 1);
        }
    }

    enters(protect: OperationId): boolean {
        return this.marks.at(protect.position) !== 0;
    }
    closeFails(point: OperationId): boolean {
        return this.failedCloses.count() !== 0 && this.failedCloses.at(point.position) !== 0;
    }
}
