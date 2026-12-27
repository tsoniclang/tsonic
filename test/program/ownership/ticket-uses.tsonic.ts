import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Action, always, Flag, FlagChange, Impossible, LivePath, LivePlace, Release, RunEnd, type Start,
    Support, SupportDetails } from "../../../src/core/bodies/release.js";
import { type Facts, None, type Subject, Use, type UseAction, UseDetails, useEnd, usePut, useRead, useTake } from "../../../src/core/bodies/verified.js";
import { ResolvedEffect } from "../../../src/core/bodies/ways.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { ScopeMark } from "../../../src/core/storage/marks.js";
import type { Place, Step } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import type { mut, uint32 } from "../../../src/platform/core.js";
import { ownedPassing, readPassing, type TypeId } from "../../../src/types/rows/type-rows.js";

function oneUse(f: mut<Facts>, at: Id<OperationRow> | Id<Action>, action: UseAction, source: Subject): Run<Use> {
    const access = action.same(useRead) ? readPassing : ownedPassing;
    const details = new UseDetails(new None(), access, new Run<Support>(0, 0), new Run<Start>(0, 0));
    const use = f.uses.add(new Use(at, 0, action, source, details));
    return f.pool.single(use);
}

export function data(f: mut<Facts>, index: uint32): Run<Use> {
    if (index === 4) return oneUse(f, new Id<OperationRow>(4), usePut, new Id<Slot>(3));
    if (index === 5) return oneUse(f, new Id<OperationRow>(5), useRead, new Id<Place>(3));
    if (index === 10) return oneUse(f, new Id<OperationRow>(10), usePut, new Id<Slot>(4));
    if (index === 11) return oneUse(f, new Id<OperationRow>(11), useTake, new Id<Slot>(4));
    return new Run<Use>(0, 0);
}

export function cleanupAction(f: mut<Facts>, index: uint32, type: TypeId, change: string): Id<Action> {
    const step = f.releases.add(new Release(new Id<Place>(index), type, always, false));
    const cannot = new Impossible(f.proofs.add(new ResolvedEffect()));
    let changes = new IdList<FlagChange>();
    if (change === "opposite" || change === "single") {
        const flag = new Id<Flag>(f.flags.count());
        const at = new Id<Action>(f.actions.count());
        changes.append(f.changes.add(new FlagChange(at, null, flag, true)));
        if (change === "opposite") changes.append(f.changes.add(new FlagChange(at, null, flag, false)));
        f.flags.add(new Flag(new Id<ScopeMark>(index), false, f.pool.run(changes)));
    }
    const id = f.actions.add(new Action(new Id<ScopeMark>(index), new RunEnd(step), null, cannot, f.pool.run(changes)));
    const use = oneUse(f, id, useEnd, new Id<Place>(index));
    f.actionUses.append(use);
    return id;
}

// The ticket is the only owner saved next to the outstanding task.
export function saved(f: mut<Facts>, change: string): Run<LivePlace> {
    if (change === "live") return new Run<LivePlace>(0, 0);
    let rights = new IdList<Support>();
    const place = new Id<Place>(0);
    if (change === "circular" || change === "cycle") {
        const self = new Id<Support>(f.supports.count());
        const next = change === "cycle" ? new Id<Support>(self.position + 1) : self;
        const parent = new SupportDetails(next, new Run<Step>(0, 0), true);
        rights.append(f.supports.add(new Support(place, place, readPassing, parent)));
        if (change === "cycle") {
            const back = new SupportDetails(self, new Run<Step>(0, 0), true);
            rights.append(f.supports.add(new Support(place, place, readPassing, back)));
        }
    }
    const path = new LivePath(f.pool.run(rights), new Run<Slot>(0, 0), new Run<Start>(0, 0), false);
    const owner = f.live.add(new LivePlace(place, change !== "duty", null, path));
    return f.pool.single(owner);
}
