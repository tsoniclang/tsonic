import type { Sequence } from "@core/bodies/statements";
import type { TypeId } from "@types/rows/type-rows";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Departure, EntryKey } from "@program/targets/control/events";
import type { Arrive, Ordered, Region, StepRef } from "@program/targets/control/cleanup";
import { design } from "../../../design.js";
import type { Enter, ScopeRef, StatementRef } from "@core/bodies/structure";

/** [lld] Emit the selected range [first, limit) under the current lexical finalizer. */
export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32, limit: uint32): void {
    design();
}

/** [lld] Visit arrival and continuation in order. Report whether any FinalizeAt has an active native selector. In write mode assign every such selector its own context. In query mode emit nothing. */
export function selectNative(frame: mut<Frame>, departure: Departure, write: boolean): boolean {
    design();
}

/** [lld] A protected general step belongs to the exact general plan of an active region in this body. An ordered suffix never covers a separate replacement plan. */
export function protectedStep(frame: Frame, source: Source, scope: ScopeRef | null, step: StepRef): boolean {
    design();
}

/** [lld] Follow the selected successors to arrival. Guard samples and changes, an explicit step or an ordered end outside the native intervals in force must run before the CLR unwinds. */
function explicitTail(frame: Frame, source: Source, scope: ScopeRef, start: EntryKey | Arrive): boolean {
    design();
}

/** [lld] A native interval must preserve the order of both success and failure. A failure selecting a native finalizer needs explicit work even with no intervening entry. If either path needs explicit work after an end in this scope, write this scope's ends at their departures. */
export function explicitEnds(frame: mut<Frame>, source: Source, scope: ScopeRef): boolean {
    design();
}

/** [lld] Preserve the original end indices. A null excludes that end and every preceding end from the common suffix. Validate the complete point, including the phase, against the selected declaration. Do not split a failing chain. */
export function protectedStarts(source: Source, region: Ordered): (Enter | StatementRef | null)[] {
    design();
}

/** [lld] An empty list gives the ordinary explicit path. The parallel action indices identify original general steps only for a fully covered physical region. */
export class Intervals {
    starts: (Enter | StatementRef | null)[];
    /** [lld] Map a later end in a common interval to the direct home that must exist before entering its try. */
    before: Map<uint32, uint32>;
    actions: uint32[];
    constructor() {
        design();
    }
}

/** [lld] Prove a zero home inert from its actual list, union or generated record layout. Examine only stored parts, and reject an unknown end, carrier, address or user duty. */
function inert(source: Source, root: TypeId): boolean {
    design();
}

/** [lld] Select direct initialized physical homes of this sequence. Verify all native routes are infallible reverse subsequences, with no samples, changes, replacement, branching or pending explicit successor. Preserve the ordered suffix solution for the other ordered scopes. */
export function intervals(frame: mut<Frame>, source: Source, node: Sequence, region: Region | null): Intervals {
    design();
}

/** [lld] Declare only later acquisitions of an inert run. Keep the original acquisition and every expression in its own order inside the new block. */
export function openInterval(frame: mut<Frame>, plan: Intervals, first: uint32, stop: uint32): void {
    design();
}

/** [lld] Emit the original end and site for one protected physical step. */
export function closePhysical(frame: mut<Frame>, source: Source, region: Region, index: uint32): void {
    design();
}
