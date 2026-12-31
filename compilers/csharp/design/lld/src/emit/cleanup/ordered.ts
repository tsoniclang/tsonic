import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Departure, EntryKey } from "@program/targets/control/events";
import type { Arrive, Ordered } from "@program/targets/control/cleanup";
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
