import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { Arithmetic, Bound, Compare, Convert, Not, Test, Unary } from "../operations/compute.js";
import type { Operation, OperationId } from "../operations/operation.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../operations/transfer.js";
import type { Block } from "../storage/block.js";
import { ElementStep, type Place, type PlaceId } from "../storage/place.js";
import type { Body } from "./body.js";
import { FirstStore, Possible, Replace } from "./release.js";
import type { Verified } from "./verified.js";

// Index by the Bound identity, never by index spelling or slot alone.
// The pin only holds its place stable. The consuming access has its own use.
export class ElementUses {
    private counts: Uint32Vector;

    constructor(code: Verified) {
        this.counts = zeros(code.body.operationCount());
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (is<Pin>(code.body.row(id).operation)) {
                continue;
            }
            const uses = code.uses(id);
            for (let i: uint32 = 0; i < uses.count; i += 1) {
                const place = code.use(code.at(uses, i)).subject;
                if (is<Id<Place>>(place)) {
                    this.record(code.body, place);
                }
            }
        }
    }

    private record(this: mut<ElementUses>, body: Body, place: PlaceId): void {
        const steps = body.place(place).steps;
        for (let i: uint32 = 0; i < steps.count; i += 1) {
            const step = body.step(body.at(steps, i));
            if (!is<ElementStep>(step)) {
                continue;
            }
            const at = step.bound;
            if (at === null) {
                continue;
            }
            const count = this.counts.at(at);
            if (count < 2) {
                this.counts.replace(at, count + 1);
            }
        }
    }

    // The one access on the successful edge. Failure and its cleanup still belong to the Bound.
    following(code: Verified, block: Block, position: uint32, test: boolean): OperationId | null {
        const body: borrow<Body> = code.body;
        const id = body.operation(block, position);
        const bound = body.row(id).operation;
        if (!is<Bound>(bound) || !bound.check(test) || this.counts.at(id.position) !== 1) {
            return null;
        }
        if (!code.reached(id) || !code.completes(id)) {
            return null;
        }
        for (let n = position + 1; n < block.count; n += 1) {
            const next = body.operation(block, n);
            if (!code.reached(next) || replacesOwner(code, next)) {
                return null;
            }
            const op = body.row(next).operation;
            const place = accessedElement(op);
            if (place !== null) {
                const steps = body.place(place).steps;
                for (let i: uint32 = 0; i < steps.count; i += 1) {
                    const step = body.step(body.at(steps, i));
                    if (!is<ElementStep>(step)) {
                        continue;
                    }
                    const check = step.bound;
                    if (check !== null && check === id.position) {
                        return next;
                    }
                }
                return null;
            }
            if (is<Pin>(op) || is<Unpin>(op)) {
                continue;
            }
            if (code.fails(next) || !code.completes(next)) {
                return null;
            }
            if (!(
                is<Arithmetic>(op) ||
                is<Unary>(op) ||
                is<Convert>(op) ||
                is<Compare>(op) ||
                is<Not>(op) ||
                is<Test>(op)
            )) {
                return null;
            }
        }
        return null;
    }
}

function replacesOwner(code: Verified, operation: OperationId): boolean {
    const starts = code.starts(operation);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (!is<Replace>(code.start(start).site) || !is<Possible>(code.answer(start))) {
            continue;
        }
        if (!is<FirstStore>(code.replaced(start))) {
            return true;
        }
    }
    return false;
}

function accessedElement(op: Operation): PlaceId | null {
    if (is<Copy>(op)) {
        return op.place;
    }
    if (is<Move>(op)) {
        return op.place;
    }
    if (is<Borrow>(op)) {
        return op.place;
    }
    return is<Write>(op) ? op.place : null;
}
