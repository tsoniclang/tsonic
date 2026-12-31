/** [lld]
 * Owns: Index journal entries by point and scope. Share list suffixes within a section by both continuations. Across
 *   departures in a body, index release actions by the checked step and its continuations. Keep the intervals crossed
 *   by each transfer. Include the construction distinction when sharing end actions.
 * Excludes: Choosing owners or destinations
 */

import { design } from "../../design.js";
import {
    type ActionId,
    type Context,
    type Release,
    ScopeExit,
    type RouteId,
    type StartId,
} from "../../core/bodies/release.js";
import type { Facts } from "../../core/bodies/verified.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Run, VerifiedPool } from "../../core/storage/run.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { Departure, Replacement } from "../places/journal.js";
import { type ListId } from "../places/lists.js";
import type { Holdings, Records } from "../places/records.js";
import { type Points } from "../state/recording.js";
import type { Routes } from "./routes.js";

import type { Reports } from "../../diagnostics/reports.js";

export class WorkAt {
    constructor(points: Points) {
        design();
    }

    collect(this: mut<WorkAt>, records: mut<Records>, held: mut<Holdings>, reports: mut<Reports>): boolean {
        design();
    }

    first(point: uint32): uint32 {
        design();
    }
    next(entry: uint32): uint32 {
        design();
    }
    scope(entry: uint32): Departure {
        design();
    }

    /** [lld]
     * Require an observation for this completed receiver write. At a shared point
     * some incoming visit must have lacked the field and every visit must now be whole.
     */
    completesReceiver(point: uint32): boolean {
        design();
    }

    /** [lld]
     * At a completing install, did some incoming visit already have
     * a whole receiver? Use the same settled visits as completesReceiver.
     * A join must retain both possibilities. Any incomplete result rules
     * out completion and therefore also conditional completion.
     */
    conditionalReceiver(point: uint32): boolean {
        design();
    }

    /** [lld] Enumerate the settled pre-store states before emitting any transfer. */
    storeCount(): uint32 {
        design();
    }

    stored(index: uint32): Replacement {
        design();
    }

    replacement(points: Points, point: uint32): Replacement {
        design();
    }
    failure(point: uint32, scope: uint32): uint32 | null {
        design();
    }
}

export class Chain implements ImplicitlyCopyable {
    readonly head: ActionId | null;
    readonly link: uint32;

    constructor(head: ActionId | null, link: uint32) {
        design();
    }
}

export class Section implements ImplicitlyCopyable {
    readonly point: uint32;
    readonly scope: ScopeId;
    readonly failure: RouteId | null;
    readonly outside: Chain;
    readonly crosses: boolean;

    constructor(point: uint32, scope: ScopeId, failure: RouteId | null, outside: Chain, crosses: boolean) {
        design();
    }
}

export class Cut implements ImplicitlyCopyable {
    readonly chain: Chain;
    readonly outside: RouteId;
    readonly start: StartId;

    constructor(chain: Chain, outside: RouteId, start: StartId) {
        design();
    }
}

export class Intervals {
    constructor() {
        design();
    }

    enter(this: mut<Intervals>, scope: ScopeId, first: ActionId | null, rest: Chain): Chain {
        design();
    }

    record(this: mut<Intervals>, route: uint32, chain: Chain): void {
        design();
    }

    chain(route: uint32): Chain {
        design();
    }

    spans(
        facts: mut<Facts>,
        routes: Routes,
        route: uint32,
        start: StartId,
        chain: Chain,
    ): Run<ScopeExit, VerifiedPool> {
        design();
    }
}

export class Tail implements ImplicitlyCopyable {
    readonly normal: ActionId | null;
    readonly failed: ActionId | null;

    constructor(normal: ActionId | null, failed: ActionId | null) {
        design();
    }
}

export class ReleaseSteps {
    constructor() {
        design();
    }

    continuation(this: mut<ReleaseSteps>, section: Section, context: Context, tail: Tail, fails: boolean): uint32 {
        design();
    }

    claim(
        this: mut<ReleaseSteps>,
        step: Release,
        clears: boolean,
        evidence: uint32 | null,
        continuation: uint32,
        next: uint32,
    ): ActionId | null {
        design();
    }
}

export class Suffixes {
    readonly lost: SlotId | null;

    constructor(lost: SlotId | null) {
        design();
    }

    key(this: mut<Suffixes>, tail: Tail): uint32 {
        design();
    }

    at(list: ListId, key: uint32): ActionId | null {
        design();
    }

    add(this: mut<Suffixes>, list: ListId, key: uint32, head: ActionId): void {
        design();
    }
}
