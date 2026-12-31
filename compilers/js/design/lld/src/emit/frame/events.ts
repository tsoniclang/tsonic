import type { StepRef } from "@program/targets/control/cleanup";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Cleanup, Entry } from "@program/targets/control/cleanup";
/** [lld] Read the point attached to the selected construct. Numeric positions only index one family of one stamped body. */
import { design } from "../../../design.js";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import type { borrow, uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Arrival, EntryKey, Departure, FinalizeAt, Event, Guard } from "@program/targets/control/events";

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
export function dispatch(frame: Frame | null, arrival: Arrival): FinalizeAt | null {
    design();
}

/** [lld] A native path needs no emitted statements only when every entry through success has no actions outside open finalizers, samples or changes and the transfer changes nothing. */
export function silentTransfer(source: Source, departure: Departure, frame: Frame | null): boolean {
    design();
}

/** [lld] Resolve the replacement through Cleanup.first. An immediate installation has one unconditional Install of this entry, with no sample, changes, successor work or failure edge. The store reads the replacement of its selected context. */
export function directInstall(cleanup: Cleanup, key: EntryKey): boolean {
    design();
}

/** [lld] A raised transfer skips native handlers inside the selected catch, finalizer or routine exit. */
export function bypassesCatch(frame: Frame, departure: Departure): boolean {
    design();
}

/** [lld] The mark in Frame.limits for a scope whose one end the native loop writes. No end and no flag of that scope is written. */
export const loopLimit: uint32 = 0xffff_fffe;

/** [lld] Whether the native loop makes this flag unnecessary. */
export function loopEnds(limits: Uint32Vector, guard: Guard): boolean {
    design();
}

/** [lld] Whether the entry samples or changes a flag that the output has. */
function flagged(entry: Entry, limits: Uint32Vector | null): boolean {
    design();
}

/** [lld] Given an effective key from Cleanup.first or Entry.success, follow resolved success references. A native finally handles only the ordered suffix open in this lexical frame, and a native loop handles its sole source end, whether ordered or a proven terminal action. Null limits admit only NoWork. */
export function silentChain(cleanup: Cleanup, key: EntryKey, limits: Uint32Vector | null): boolean {
    design();
}

/** [lld] A single unconditional installation of the named value, without preconditions or another step. Use for direct stores and both arms of a fallible end. */
export function soleInstall(cleanup: Cleanup, start: StepRef, expected: EntryKey): boolean {
    design();
}

/** [lld] Count the enclosing native handlers retained on arrival at a catch, finalizer or routine exit. */
export function retainedHandlers(frame: Frame, arrival: Arrival): uint32 {
    design();
}
