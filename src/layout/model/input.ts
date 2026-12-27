import { Id } from "@base/identity/id";
import { type Use, usePut, type Verified } from "@core/bodies/verified";
import type { Place } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import { is } from "@platform/core";

// Index and key evaluations have their own ordered uses. A projected store
// still needs its root binding, whereas a whole-slot Put defines that binding.
export function inputSlot(code: Verified, use: Use): SlotId | null {
    const subject = use.subject;
    if (is<Id<Slot>>(subject)) return use.action.same(usePut) ? null : subject;
    if (!is<Id<Place>>(subject)) return null;
    const place = code.body.place(subject);
    if (use.action.same(usePut) && place.steps.count === 0) return null;
    const root = place.root;
    return is<Id<Slot>>(root) ? root : null;
}
