import { design } from "../../../design.js";
import type { borrow, mut, uint32 } from "@platform/core";
import type { BindingRef } from "@core/bodies/structure";
import type { NativeGroup } from "@program/targets/control/cleanup";
import type { Event, Outcome, Outcomes } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Read signal alternatives and the projection’s equivalence classes for local work. */
export const completed: uint32 = 0;
export const failed: uint32 = 1;
export const left: uint32 = 2;
export const yes: uint32 = 3;
export const no: uint32 = 4;
export const exhausted: uint32 = 5;
export const closed: uint32 = 6;
export const replacement: uint32 = 7;

/** [lld] Read the named signal from this exact row. Replacement uses its entry key separately. */
export function signal(row: Outcomes, kind: uint32): borrow<Outcome | null, row> {
    design();
}

/** [lld] Test whether any applicable row carries explicit native work. For replacement require a barrier unless every reachable row is a direct install. */
export function explicitWork(frame: Frame, source: Source, event: Event, kind: uint32): boolean {
    design();
}

/** [lld] Does the event supply a failed Path requiring the native check itself, including silent failure propagation? */
export function canFail(event: Event): boolean {
    design();
}

/** [lld] Read the shared destination binding on the possible leave rows of one return or throw. */
export function payload(event: Event): BindingRef | null {
    design();
}

/** [lld] Check the actual result of every delivery at this point. */
export function checkResults(frame: mut<Frame>, source: Source, event: Event): void {
    design();
}

/** [lld] Compare the lexical selector to Waiting.entry at each supplied group index. Event positions are local to that event. */
export function member(frame: mut<Frame>, event: Event, group: NativeGroup): ExpressionId {
    design();
}
