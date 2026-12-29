import { Id } from "@base/identity/id";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { type Fillers, wholeSlot } from "@core/bodies/fillers";
import type { Support } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { Borrow } from "@core/operations/transfer";
import { ElementStep, FieldStep, selector } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { is, type mut, type uint32 } from "@platform/core";

// Naming a slot applies throughout this body. The grant establishes the path at the wait,
// and the one initializer ensures it also names that path on a route bypassing the wait.
export function nameCrossings(
    code: Verified,
    fillers: Fillers,
    names: mut<Uint32Vector>,
    kept: mut<Uint32Vector>,
): void {
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const live = code.live(id);
        for (let i: uint32 = 0; i < live.count; i += 1) {
            const row = code.livePlace(code.at(live, i));
            for (let k: uint32 = 0; k < row.supports.count; k += 1) {
                const right = code.support(code.at(row.supports, k));
                direct(code, fillers, right, names, kept);
            }
        }
    }
}

function direct(
    code: Verified,
    fillers: Fillers,
    right: Support,
    names: mut<Uint32Vector>,
    kept: mut<Uint32Vector>,
): void {
    if (right.grant === null || right.parent !== null) {
        return;
    }
    const grant = code.body.row(right.grant).operation;
    if (!is<Borrow>(grant)) {
        return;
    }
    const holder = wholeSlot(code.body, right.at);
    if (holder === null || code.body.slot(holder).content.owned()) {
        return;
    }
    const init = fillers.lent(holder);
    if (init === null || !init.result.same(grant.result)) {
        return;
    }
    const place = code.body.place(grant.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || !code.body.slot(root).content.owned()) {
        return;
    }
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const step = code.body.step(code.body.at(place.steps, i));
        if (!is<FieldStep | ElementStep>(step)) {
            return;
        }
    }
    // Keep the original evaluations. The checked Bound runs at the borrow, never at a later use.
    for (let i: uint32 = 0; i < place.steps.count; i += 1) {
        const key = selector(code.body.step(code.body.at(place.steps, i)));
        if (key !== null) {
            names.replace(key.position, 0);
            kept.replace(key.position, 1);
        }
    }
    kept.replace(root.position, 1);
    names.replace(grant.result.position, grant.place.position + 1);
    names.replace(holder.position, grant.place.position + 1);
}
