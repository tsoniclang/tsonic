import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { ByFlag, Release, type ReleaseStep } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { Slot } from "@core/storage/slot";
import { is, move, type uint32 } from "@platform/core";
import type { Releases } from "@program/targets/releases";

// Rust's initialization analysis cannot relate a conditional move to a separate boolean.
export function manualSlots(code: Verified, lists: Releases): Uint32Vector {
    let manual = zeros(code.body.rows.slots.count());
    for (let i: uint32 = 0; i < code.facts.releases.count(); i += 1) {
        const id = new Id<ReleaseStep>(i);
        const step = code.facts.releases.at(id);
        if (!lists.does(id) || !is<Release>(step) || !is<ByFlag>(step.when)) continue;
        const root = code.body.rows.places.at(step.place).root;
        if (is<Id<Slot>>(root)) manual.replace(root.position, 1);
    }
    return move(manual);
}
