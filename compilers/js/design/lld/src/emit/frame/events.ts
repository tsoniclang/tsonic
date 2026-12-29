import type { StepRef } from "@program/targets/control/cleanup";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Cleanup } from "@program/targets/control/cleanup";
/** [lld] Read the point attached to the selected construct. Numeric positions only index one family of one stamped body. */
import { design } from "../../../design.js";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import type { borrow, uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type {
    Arrival,
    EntryKey,
    Departure,
    Outcome,
    FinalizeAt,
    Event,
    Outcomes,
} from "@program/targets/control/events";

/** [lld] Select the statement or expression by point.node, then its event by point.phase. Use the original site including any foreign module. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Read the Sequence.enter event named by this finalizer. */
export function finalizerEntry(body: SelectedBody, id: StatementRef): borrow<Event, body> {
    design();
}

/** [lld] Count the supplied context rows at the named finalizer entry. */
export function contexts(event: Event): uint32 {
    design();
}

/** [lld] Identify an arrival which requires a runtime selector even after silent cleanup. */
export function dispatch(source: Source, arrival: Arrival): FinalizeAt | null {
    design();
}

/** [lld] Use the destination index directly at its enter event. For other events ask Event.index with the exact context at that entry, or the routine's initial context. */
export function eventIndex(event: Event, frame: Frame, source: Source): uint32 {
    design();
}

/** [lld] Read Event.at for the selected index. Shared owns both equality of contexts and the proof for a single answer. */
export function outcomesAt(event: Event, frame: Frame, source: Source): borrow<Outcomes, event> {
    design();
}

/** [lld] A native path needs no emitted statements only when every entry through success has no actions outside open finalizers, samples or changes and the transfer changes nothing. */
export function silentTransfer(source: Source, departure: Departure, limits: Uint32Vector | null): boolean {
    design();
}

/** [lld] Local and impossible outcomes need no transfer code. For Path use the complete projected chain. */
export function silent(source: Source, signal: Outcome | null, limits: Uint32Vector | null): boolean {
    design();
}

/** [lld] Resolve the replacement through Cleanup.first. An immediate installation has one unconditional Install of this entry, with no sample, changes, successor work or failure edge. The store reads the replacement of its selected context. */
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
