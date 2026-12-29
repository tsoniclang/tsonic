import type { StepRef } from "@program/targets/control/cleanup";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Cleanup } from "@program/targets/control/cleanup";
/** [lld] Read the point attached to the selected construct. Numeric positions only index one family of one stamped body. */
import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { borrow } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { EntryKey, Departure, Outcome, Context, Event, Outcomes } from "@program/targets/control/events";

/** [lld] Select the statement or expression by point.node, then its event by point.phase. Use the original site including any foreign module. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Read the direct row or the exact waiting and closing case. Use native finally for multiple cases only when all cases have the same delivery and no explicit transfer work. All cases must agree on absence of replacement or all require the same event’s direct installation. A missing required case is an internal error. */
export function outcomesAt(event: Event, active: Context, cleanup: Cleanup): borrow<Outcomes, event> {
    design();
}

/** [lld] A native path needs no emitted statements only when every entry through success has no actions outside open finalizers, samples or changes and the transfer changes nothing. */
export function silentTransfer(cleanup: Cleanup, departure: Departure, limits: Uint32Vector | null): boolean {
    design();
}

/** [lld] Local and impossible outcomes need no transfer code. For Path use the complete projected chain. */
export function silent(cleanup: Cleanup, signal: Outcome | null, limits: Uint32Vector | null): boolean {
    design();
}

/** [lld] Match the entire selected waiting and closing context, including pending values and resume destinations. */
export function matches(left: Context, right: Context): boolean {
    design();
}

/** [lld] Resolve the replacement through Cleanup.first. An immediate installation has one unconditional Install of this entry, with no sample, changes, successor work or failure edge. This is the same decision at Store and when a JS finally carries several waiting contexts. */
export function directInstall(cleanup: Cleanup, key: EntryKey): boolean {
    design();
}

/** [lld] Compare the stamped point including node family and phase. */
export function samePoint(left: Point, right: Point): boolean {
    design();
}

/** [lld] Given an effective key from Cleanup.first or Entry.success, follow resolved success references. A native finally handles only the ordered suffix open in this lexical frame. Null limits admit only NoWork. */
export function silentChain(cleanup: Cleanup, key: EntryKey, limits: Uint32Vector | null): boolean {
    design();
}

/** [lld] A single unconditional installation of the named value, without preconditions or another step. Use for direct stores and both arms of a fallible end. */
export function soleInstall(cleanup: Cleanup, start: StepRef, expected: EntryKey): boolean {
    design();
}
