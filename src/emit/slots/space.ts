import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { failure } from "@program/targets/exits";
import { ByFlag, type Continuation, Release, type ReleaseStep } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { Slot } from "@core/storage/slot";
import { is, move, type uint32 } from "@platform/core";
import type { Releasing } from "@program/targets/releasing";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

// Rust's initialization analysis cannot relate a conditional move to a separate boolean.
export function manualSlots(code: Verified, releasing: Releasing): Uint32Vector {
    let manual = zeros(code.body.rows.slots.count());
    for (let i: uint32 = 0; i < code.facts.releases.count(); i += 1) {
        const id = new Id<ReleaseStep>(i);
        const step = code.facts.releases.at(id);
        if (!is<Release>(step) || !is<ByFlag>(step.when) || step.plain || !releasing.has(step.type)) continue;
        const root = code.body.rows.places.at(step.place).root;
        if (is<Id<Slot>>(root)) manual.replace(root.position, 1);
    }
    // A result waiting across a finalizer is live on its own route only.
    for (let i: uint32 = 0; i < code.facts.continuations.count(); i += 1) {
        const row = code.facts.continuations.at(new Id<Continuation>(i));
        const slot = row.value;
        if (slot !== null && !failure(code, row.edge)) manual.replace(slot.position, 1);
    }
    return move(manual);
}

// Rust cannot see individual initialized fields behind a raw storage pointer.
// Keep even releases without a user hook for those roots.
export function keptStorage(code: Verified, frame: Frame, tree: Tree): Uint32Vector {
    let kept = zeros(code.facts.releases.count());
    for (let i: uint32 = 0; i < code.facts.releases.count(); i += 1) {
        const step = code.facts.releases.at(new Id<ReleaseStep>(i));
        if (!is<Release>(step)) continue;
        const root = code.body.rows.places.at(step.place).root;
        if (is<Id<Slot>>(root) && (frame.building(root) || tree.bindings.at(frame.name(root)).manual)) kept.replace(i, 1);
    }
    return move(kept);
}
