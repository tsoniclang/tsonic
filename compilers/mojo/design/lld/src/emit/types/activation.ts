/** [lld] A suspended execution returns its owned carrier. No synchronous loan crosses that boundary. */
/** [lld]
 * Owns: Typed step and activation storage.
 * The wrapper and step use the same input read conversion when filling a separate owned home.
 * Excludes: Tracing child frames, grant propagation or invoking a second body writer.
 */

import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { Routine } from "../../tree/routine.js";
import type { List } from "@platform/list";
import type { Reading } from "../frame/source.js";
import type { Run } from "../../tree/run.js";
import type { Parameter } from "../../tree/type.js";
import type { Frame, Home } from "../frame/frame.js";

/** [lld] Native task protocols. The driver consumes the common release suffix after a terminal result or failure and after cancellation. A suspension must leave the fields live. `captured` says that the frame holds the address of its environment, because the step reads a capture that has no field or fills a guarded one. The address has the origin parameter of the frame. */
export class FrameMethods implements ImplicitlyCopyable {
    readonly step: Routine;
    readonly close: Routine | null;
    readonly captured: boolean;
    constructor(step: Routine, close: Routine | null, captured: boolean) {
        this.step = step;
        this.close = close;
        this.captured = captured;
    }
}

/** [lld] Use FrameNames.dispatched for the Suspended trait and the step parameter, including AsyncSequence with NoneType StepInput. Only the direct synchronous form uses Stepped. Declare the closed frame with origin parameters from the selected signature and homes. Emit the same requested fields in declaration and initialization. Implicit executor inputs arrive with step and carry no stored frame origin. Attach the already emitted step and entry wrapper. Use Signature.homes to supply a stored home from its named input. A stored receiver or parameter represents itself when directly retained. Initialize each plain field once in the memberwise initializer, applying its ownership mode. Use the same association for guarded fills after allocation. Do not materialize a second field for an input that is never read directly. Fill guarded inputs before their first consumer. Finish a step only on a reachable root fallthrough or selected terminal transfer. For a fully initialized task use start_task. Guarded input fills that require the stable address precede an explicit first run. Defer the first producer step. Render the base item and each field using the enclosing origin parameters. Return to the enclosing mode before emitting method signatures and maker values. Inside step, close and result disposal, keep references to the concrete fields of the one selected frame instantiation. Never expose a wildcard in a stored field declaration. */
export function activation(
    link: mut<Link>,
    reading: Reading,
    storage: List<Home>,
    fields: Uint32Vector,
    routines: FrameMethods,
): void {
    design();
}

/** [lld] Emit the step and its wrapper. Match the dispatched frame convention with a NoneType loop parameter when the driver needs a step but the producer uses no executor. Only saved values with a native home and projected guard bits occupy fields. Initialize every guard in the maker from Region.initial. The step reads the same bit on a resume. A projected alias uses its selected home and needs no extra empty slot. Initialize scalar capture fields directly from the corresponding environment member in the maker. Use one field for both entry and later reads. The step never names a parameter local to the maker. Supply an entry loan from the original native parameter place and a copied input home from its named input. Never lend a transient result. Read a borrowed capture directly from the environment at its declared capture index. Preserve its held type. The step owns the root block opened at entry. Close it and its local prefix before starting independent close and maker blocks. A maker cannot enclose the step or claim its local declarations. A Mojo frame must initialize every field. Supply the selected initial bit for an initially read flag, and an inert false for any other Bool field. Sequence entry only resets flags with an initial read. A cell read argument already carries its pointer. Forward it to a stored loan and expose the place for an owned copy. */
export function writeSuspended(reading: Reading, frame: mut<Frame>, inputs: Run<Parameter>): Routine {
    design();
}
