import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { EntryKey } from "@program/targets/control/events";
import type { Arrive, Ordered } from "@program/targets/control/cleanup";
import { design } from "../../../design.js";
import type { Enter, ScopeRef, StatementRef } from "@core/bodies/structure";

/** [lld] Emit the selected range [first, limit) under the current lexical finalizer. */
export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32, limit: uint32): void {
    design();
}

/** [lld] Follow the selected successors to arrival. An explicit step or an ordered end outside the native intervals in force must run before the CLR unwinds. */
function explicitTail(frame: Frame, source: Source, scope: ScopeRef, start: EntryKey | Arrive): boolean {
    design();
}

/** [lld] A native interval must preserve the order of both success and failure. If either path needs explicit work after an end in this scope, write this scope's ends at their departures. */
export function explicitEnds(frame: Frame, source: Source, scope: ScopeRef): boolean {
    design();
}

/** [lld] One certified interval per ordered end, indexed in end order. Return an empty list for dynamic work. */
export function protectedStarts(region: Ordered): (Enter | StatementRef)[] {
    design();
}
