import type { BodyStamps } from "../../../../src/core/bodies/structure.js";
import {
    ClassForm,
    ClassLayout,
    PlatformClass,
    Cleanup,
    type Field,
    type CleanupPart,
} from "../../../../src/core/storage/layout.js";
import type { Origin } from "../../../../src/core/storage/origin.js";
import type { Declaration } from "../../../../src/names/declarations/declaration.js";
import { Driver, DriverBodies } from "../../../../src/program/rows/driver.js";
import type { ProgramRows } from "../../../../src/program/rows/program.js";
import { categoryOwner } from "../../../../src/source/facts.js";
import { kindNominal } from "../../../../src/types/domains/domains.js";
import type { Types } from "../../../../src/types/formation/formation.js";
import { Edge, wayClosed } from "../../../../src/core/bodies/edge.js";
import { Id } from "../../../../src/base/identity/id.js";
import { IdList } from "../../../../src/base/identity/list.js";
import {
    Action,
    always,
    Flag,
    FlagChange,
    Impossible,
    LivePath,
    LivePlace,
    Release,
    RunEnd,
    ScopeExit,
    type Start,
    Support,
    SupportDetails,
} from "../../../../src/core/bodies/release.js";
import {
    type Facts,
    None,
    type Subject,
    Use,
    type UseAction,
    UseDetails,
    useEnd,
    usePut,
    useRead,
    useTake,
} from "../../../../src/core/bodies/verified.js";
import { ResolvedEffect } from "../../../../src/core/bodies/ways.js";
import type { OperationRow } from "../../../../src/core/operations/operation.js";
import type { ScopeMark } from "../../../../src/core/storage/marks.js";
import type { Place, Step } from "../../../../src/core/storage/place.js";
import { Run, type ProgramPool, type VerifiedPool } from "../../../../src/core/storage/run.js";
import type { Slot } from "../../../../src/core/storage/slot.js";
import { is, type mut, type uint32 } from "../../../../src/platform/core.js";
import { ownedPassing, readPassing, type TypeId, type TypeRow } from "../../../../src/types/rows/type-rows.js";

import { ticketFrame } from "./frame.tsonic.js";

// The ticket body awaits tick. Its selected executor is external and independent of Ticket.
export function ticketDriver(stamps: mut<BodyStamps>, types: mut<Types>, rows: mut<ProgramRows>, site: Origin): Driver {
    const name = new Id<Declaration>(2);
    const type = types.nominal(name, new IdList<TypeRow>(), kindNominal);
    rows.addName(name, "Executor", site);
    const form = new ClassForm(false, new PlatformClass(categoryOwner, null, null), false, "Executor");
    rows.addForm(name, form);
    rows.addClass(new ClassLayout(site, type, "Executor", form, new Run<Field, ProgramPool>(0, 0)));
    rows.addEvidence(type, false, false);
    rows.addCleanup(new Cleanup(type, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    return new Driver(new DriverBodies(null, null, ticketFrame(stamps, types, rows, site), null), type, null, null);
}

function oneUse(
    f: mut<Facts>,
    at: Id<OperationRow> | Id<Action>,
    action: UseAction,
    source: Subject,
): Run<Use, VerifiedPool> {
    const access = action.same(useRead) ? readPassing : ownedPassing;
    const details = new UseDetails(
        new None(),
        access,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    const use = f.uses.add(new Use(at, 0, action, source, details));
    return f.pool.single(use);
}

export function data(f: mut<Facts>, index: uint32): Run<Use, VerifiedPool> {
    if (index === 4) {
        return oneUse(f, new Id<OperationRow>(4), usePut, new Id<Slot>(3));
    }
    if (index === 5) {
        return oneUse(f, new Id<OperationRow>(5), useRead, new Id<Place>(3));
    }
    if (index === 10) {
        return oneUse(f, new Id<OperationRow>(10), usePut, new Id<Slot>(4));
    }
    if (index === 11) {
        return oneUse(f, new Id<OperationRow>(11), useTake, new Id<Slot>(4));
    }
    return new Run<Use, VerifiedPool>(0, 0);
}

export function cleanupAction(f: mut<Facts>, index: uint32, type: TypeId, change: string): Id<Action> {
    const step = f.releases.add(new Release(new Id<Place>(index), type, always, false, false));
    const cannot = new Impossible(f.proofs.add(new ResolvedEffect()));
    let changes = new IdList<FlagChange>();
    if (change === "opposite" || change === "single") {
        const flag = new Id<Flag>(f.flags.count());
        const at = new Id<Action>(f.actions.count());
        changes.append(f.changes.add(new FlagChange(at, null, flag, true)));
        if (change === "opposite") {
            changes.append(f.changes.add(new FlagChange(at, null, flag, false)));
        }
        f.flags.add(new Flag(new Id<ScopeMark>(index), false, f.pool.run(changes)));
    }
    const id = f.actions.add(new Action(new Id<ScopeMark>(index), new RunEnd(step), null, cannot, f.pool.run(changes)));
    const use = oneUse(f, id, useEnd, new Id<Place>(index));
    f.actionUses.append(use);
    return id;
}

// The ticket is the only owner saved next to the outstanding task.
export function saved(f: mut<Facts>, change: string): Run<LivePlace, VerifiedPool> {
    if (change === "live") {
        return new Run<LivePlace, VerifiedPool>(0, 0);
    }
    let rights = new IdList<Support>();
    const place = new Id<Place>(0);
    if (change === "circular" || change === "cycle") {
        const self = new Id<Support>(f.supports.count());
        const next = change === "cycle" ? new Id<Support>(self.position + 1) : self;
        const parent = new SupportDetails(next, new Run<Step, VerifiedPool>(0, 0), true, false);
        rights.append(f.supports.add(new Support(place, place, readPassing, parent, null)));
        if (change === "cycle") {
            const back = new SupportDetails(self, new Run<Step, VerifiedPool>(0, 0), true, false);
            rights.append(f.supports.add(new Support(place, place, readPassing, back, null)));
        }
    }
    const path = new LivePath(
        f.pool.run(rights),
        new Run<Slot, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
        false,
    );
    const owner = f.live.add(new LivePlace(place, change !== "duty", null, path));
    return f.pool.single(owner);
}

export function twistIntervals(facts: mut<Facts>, change: string): void {
    if (change === "duplicate scope") {
        const last = new Id<ScopeExit>(facts.exits.count() - 1);
        const row: ScopeExit = facts.exits.at(last);
        const empty = facts.exits.add(new ScopeExit(row.scope, row.start, row.first, row.first));
        let exits = new IdList<ScopeExit>();
        exits.append(empty);
        exits.append(last);
        facts.spans.exchange(row.start, facts.pool.run(exits));
    }
    if (change === "wrong interval") {
        const exit = facts.exits.pop();
        const rootEnd = new Id<Action>(1);
        facts.exits.add(new ScopeExit(new Id<ScopeMark>(1), exit.start, rootEnd, null));
    }
    // Ticket's first root exit is 0+. Its other two belong to the
    // resumptions of an error and a close. The first G exit is empty.
    let root = false;
    for (let i: uint32 = 0; i < facts.exits.count(); i += 1) {
        const row: ScopeExit = facts.exits.at(new Id<ScopeExit>(i));
        const empty = new Run<ScopeExit, VerifiedPool>(0, 0);
        if (row.scope.position === 2 && change === "missing empty") {
            facts.spans.exchange(row.start, empty);
        }
        const site = facts.starts.at(row.start).site;
        if (row.scope.position === 4 && change === "include holding" && is<Edge>(site) && site.way.same(wayClosed)) {
            const spans = facts.spans.at(row.start);
            let changed = new IdList<ScopeExit>();
            changed.append(facts.exits.add(new ScopeExit(row.scope, row.start, new Id<Action>(0), null)));
            for (let j: uint32 = 1; j < spans.count; j += 1) {
                changed.append(facts.pool.at(spans, j));
            }
            facts.spans.exchange(row.start, facts.pool.run(changed));
            return;
        }
        if (row.scope.position !== 0) {
            continue;
        }
        if ((change === "missing root" && !root) || (change === "missing resumed" && root)) {
            facts.spans.exchange(row.start, empty);
            return;
        }
        if (change === "truncated interval") {
            const replacement = facts.exits.add(new ScopeExit(row.scope, row.start, null, null));
            facts.spans.exchange(row.start, facts.pool.single(replacement));
            return;
        }
        root = true;
    }
}
