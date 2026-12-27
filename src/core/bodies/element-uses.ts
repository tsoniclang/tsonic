import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { Arithmetic, Bound, Compare, Convert, Not, Test, Unary } from "../operations/compute.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../operations/transfer.js";
import type { Block } from "../storage/block.js";
import { ElementStep, type PlaceId } from "../storage/place.js";
import type { BodyRows } from "./body.js";
import { Inputs } from "./inputs.js";
import type { Verified } from "./verified.js";

// Index by the Bound identity, never by index spelling or slot alone.
// A pin holds its place but does not read it. Inputs already makes that distinction.
export class ElementUses {
    private counts: Uint32Vector;

    constructor(code: Verified) {
        this.counts = zeros(code.body.rows.operations.count());
        let inputs = new Inputs();
        for (let n: uint32 = 0; n < code.body.rows.operations.count(); n += 1) {
            const id = new Id<OperationRow>(n);
            if (!code.reached(id)) continue;
            inputs.read(code.body.rows, code.body.rows.operations.at(id).operation);
            for (let i: uint32 = 0; i < inputs.count(); i += 1) {
                const place = inputs.at(i).place;
                if (place !== null) this.record(code.body.rows, place);
            }
        }
    }

    private record(this: mut<ElementUses>, rows: BodyRows, place: PlaceId): void {
        const steps = rows.places.at(place).steps;
        for (let i: uint32 = 0; i < steps.count; i += 1) {
            const step = rows.steps.at(rows.pool.at(steps, i));
            if (!is<ElementStep>(step)) continue;
            const at = step.bound;
            if (at === null) continue;
            const count = this.counts.at(at);
            if (count < 2) this.counts.replace(at, count + 1);
        }
    }

    // The one access on the successful edge. Failure and its cleanup still belong to the Bound.
    following(code: Verified, block: Block, position: uint32, test: boolean): OperationId | null {
        const rows: borrow<BodyRows> = code.body.rows;
        const id = rows.operation(block, position);
        const bound = rows.operations.at(id).operation;
        if (!is<Bound>(bound) || !bound.check(test) || this.counts.at(id.position) !== 1) return null;
        if (!code.reached(id) || !code.facts.operations.at(id).completes) return null;
        for (let n = position + 1; n < block.count; n += 1) {
            const next = rows.operation(block, n);
            const facts = code.facts.operations.at(next);
            if (!facts.reached || facts.previous !== null) return null;
            const op = rows.operations.at(next).operation;
            const place = accessedElement(op);
            if (place !== null) {
                const steps = rows.places.at(place).steps;
                for (let i: uint32 = 0; i < steps.count; i += 1) {
                    const step = rows.steps.at(rows.pool.at(steps, i));
                    if (!is<ElementStep>(step)) continue;
                    const check = step.bound;
                    if (check !== null && check === id.position) return next;
                }
                return null;
            }
            if (is<Pin>(op) || is<Unpin>(op)) continue;
            if (facts.fails || !facts.completes) return null;
            if (!(is<Arithmetic>(op) || is<Unary>(op) || is<Convert>(op) || is<Compare>(op) || is<Not>(op) || is<Test>(op))) return null;
        }
        return null;
    }
}

function accessedElement(op: Operation): PlaceId | null {
    if (is<Copy>(op)) return op.place;
    if (is<Move>(op)) return op.place;
    if (is<Borrow>(op)) return op.place;
    return is<Write>(op) ? op.place : null;
}
