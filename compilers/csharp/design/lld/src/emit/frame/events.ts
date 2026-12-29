import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { NativeGroup } from "@program/targets/control/cleanup";
import type { Frame } from "./frame.js";
import type { List } from "@platform/list";
import type { Source } from "./source.js";
import type { Signal } from "@program/targets/control/bodies";
import type { Event, Outcomes, Outcome } from "@program/targets/control/events";

/** [lld] Read the phase from the named statement or expression, including its own fault and source range. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Append the only local block directly. For distinct work, skip empty blocks and emit each other block once under the innermost active finalizer selector. Match the Waiting.entry of every original index in this native group. Reuse an explicit join selector or reserve a native one at first use. */
export function emitGroup(frame: mut<Frame>, event: Event, group: NativeGroup, count: uint32, block: uint32): void {
    design();
}

/** [lld] Use Event.at with the supplied local index, including Resumption.context at its pending event or FinalizeAt.context at its own enter event. */
export function resumeAt(event: Event, index: uint32): borrow<Outcomes, event> {
    design();
}

/** [lld] Record one supplied signal at the operation that emits it. Use the actual group or checked resumption index. Report impossible alternatives and direct native continuations distinctly. */
export function handled(
    frame: mut<Frame>,
    event: Event,
    row: uint32 | NativeGroup,
    signal: Signal,
    answer: Outcome | null,
): void {
    design();
}

/** [lld] At emission of a statement or expression record native fallthrough, branching and propagation without extra cleanup. Never discharge a replacement here. */
export function nativeEdges(frame: mut<Frame>, source: Source, events: List<Event>): void {
    design();
}

/** [lld] Check only the selected local signal. Never report a nonempty cleanup entry as a passive CLR transfer. Use Signal.outcome on the group representative. Replacement retains its independent handling. */
function nativeEdge(frame: mut<Frame>, source: Source, event: Event, group: NativeGroup, signal: Signal): void {
    design();
}
