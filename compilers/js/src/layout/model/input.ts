import { FirstStore, Possible, Replace } from "@core/bodies/release";
import type { OperationId } from "@core/operations/operation";
import { is, type uint32 } from "@platform/core";
import { type Use, usePut, type Verified } from "@core/bodies/verified";
import type { SlotId } from "@core/storage/slot";
import { base, whole } from "@program/reads/slot-access";

// Index and key evaluations have their own ordered uses. A projected store
// still needs its root binding, whereas a whole-slot Put defines that binding.
export function inputSlot(code: Verified, use: Use): SlotId | null {
    if (use.action.same(usePut) && whole(code.body, use.subject) !== null) {
        return null;
    }
    return base(code.body, use.subject);
}

// The previous contents require their own binding even when ending them needs no JS.
export function replaces(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const at = code.at(starts, i);
        if (!is<Replace>(code.start(at).site) || !is<Possible>(code.answer(at))) {
            continue;
        }
        if (!is<FirstStore>(code.replaced(at))) {
            return true;
        }
    }
    return false;
}
