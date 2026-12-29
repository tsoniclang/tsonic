/** [lld] Write each event at its lexical position, using the projection’s equivalence classes for local work. */
import { design } from "../../../design.js";
import type { borrow, mut, uint32 } from "@platform/core";
import type { BindingRef } from "@core/bodies/structure";
import type { NativeGroup } from "@program/targets/control/cleanup";
import type { Event, Outcome, Outcomes } from "@program/targets/control/events";
import type { Block } from "../../tree/block.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export const completed: uint32 = 0;
export const failed: uint32 = 1;
export const left: uint32 = 2;
export const yes: uint32 = 3;
export const no: uint32 = 4;
export const exhausted: uint32 = 5;
export const closed: uint32 = 6;
export const replacement: uint32 = 7;

/** [lld] Read the named signal from this exact row. Replacement uses its entry key separately. */
function signal(row: Outcomes, kind: uint32): borrow<Outcome | null, row> {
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

/** [lld] Apply the local action of one representative, with the supplied assignment or invocation for replacement. Use the plain operation in a context without replacement work. */
function perform(frame: mut<Frame>, source: Source, row: Outcomes, kind: uint32, installation: Block | null): void {
    design();
}

/** [lld] Compare the lexical selector to Waiting.entry at each supplied group index. Event positions are local to that event. */
function member(frame: mut<Frame>, event: Event, group: NativeGroup): ExpressionId {
    design();
}

/** [lld] Apply the signal directly for a single row or group. Otherwise branch only around the distinct local work. Preserve native control and the original waiting transfer outside the group. */
export function writeSignal(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    kind: uint32,
    installation: Block | null,
): void {
    design();
}
