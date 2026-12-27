import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { neverFails, type Verified } from "@core/bodies/verified";
import { Handler, Possible, type RouteId, type Start } from "@core/bodies/ways";
import type { ScopeMark } from "@core/storage/marks";
import type { Run } from "@core/storage/run";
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

    constructor(code: Verified) {
        this.marks = zeros(code.body.operationCount());
        for (let i: uint32 = 0; i < code.body.scopeCount(); i += 1) {
            this.from(code, code.boundaries(new Id<ScopeMark>(i)));
        }
        let id = code.nextReached(0);
        while (id !== null) {
            this.from(code, code.starts(id));
            const waits = code.continuations(id);
            for (let i: uint32 = 0; i < waits.count; i += 1) {
                this.destination(code, code.waiting(code.at(waits, i)).resume);
            }
            id = code.nextReached(id.position + 1);
        }
    }

    private from(this: mut<Handlers>, code: Verified, starts: Run<Start>): void {
        for (let i: uint32 = 0; i < starts.count; i += 1) {
            const answer = code.answer(code.at(starts, i));
            if (is<Possible>(answer)) this.destination(code, answer.route);
        }
    }

    private destination(this: mut<Handlers>, code: Verified, route: RouteId): void {
        const to = code.route(route).to;
        if (is<Handler>(to)) this.marks.replace(to.protect.position, 1);
    }

    enters(protect: OperationId): boolean { return this.marks.at(protect.position) !== 0; }
}
