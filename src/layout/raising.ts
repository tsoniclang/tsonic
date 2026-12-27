import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { neverFails, type Verified } from "@core/bodies/verified";
import { Handler, Possible, type RouteId, type Start, type Waiting } from "@core/bodies/release";
import { ClosingBody } from "@core/bodies/ways";
import type { OperationId } from "@core/operations/operation";
import { is, type mut, type uint32 } from "@platform/core";

// Synchronous routines use raises Failure. A task delivers the same error through its frame.
export function raises(code: Verified): boolean {
    return !code.effect().same(neverFails);
}

// Mojo diagnoses an except without a throwing path. Collect the actual handler destinations,
// including an empty catch and one reached only from a failed end or a resumed finalizer.
export class Handlers {
    private marks: Uint32Vector;
    private failedCloses: Uint32Vector;

    constructor(code: Verified) {
        this.marks = zeros(code.body.operationCount());
        this.failedCloses = zeros(0);
        for (let i: uint32 = 0; i < code.startCount(); i += 1) {
            const id = new Id<Start>(i);
            const answer = code.answer(id);
            if (!is<Possible>(answer)) continue;
            this.destination(code, answer.route);
            const closing = code.start(id).closing;
            if (closing === null) continue;
            const reason = code.route(answer.route).reason;
            if (!is<ClosingBody>(reason) || reason.error === null) continue;
            if (this.failedCloses.count() === 0) this.failedCloses = zeros(code.body.operationCount());
            this.failedCloses.replace(code.closing(closing).point.position, 1);
        }
        for (let i: uint32 = 0; i < code.waitingCount(); i += 1) {
            this.destination(code, code.waiting(new Id<Waiting>(i)).resume);
        }
    }

    private destination(this: mut<Handlers>, code: Verified, route: RouteId): void {
        const to = code.route(route).to;
        if (is<Handler>(to)) this.marks.replace(to.protect.position, 1);
    }

    enters(protect: OperationId): boolean { return this.marks.at(protect.position) !== 0; }
    closeFails(point: OperationId): boolean { return this.failedCloses.count() !== 0 && this.failedCloses.at(point.position) !== 0; }
}
