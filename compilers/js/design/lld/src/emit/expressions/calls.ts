import { design } from "../../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { Call } from "@core/bodies/expressions";
import type { mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Forward, Invocation, Submissions } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../frame/address.js";

/** [lld] Read the selected slot from the closed interface layout. A direct method uses its native property, a unique free function takes the explicit receiver. */
export function directSlot(source: Source, call: Call<Use, Invocation>): InstanceId | null {
    design();
}

/** [lld] Keep argument evaluation, passing rights and actual invocation separate, including for machine and external calls. */
/** [lld] Use Invocation.target, signature, device and requiresExecutor. For DispatchSlot use receiver on the evaluated view with takesPlace at signature input zero, including its key before the remaining arguments. Forward identifies a bound host. Substitute a null kernel handle only at Submissions.launches positions after input preparation. Retain an independent pending task root only with retainsTask. Give retainTask the promise, delivered payload releaser, selected frame admission and executor in that order. Handle the invoke event separately from failed arguments. Capture a returned key before reuse. */
export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    inputs: List<Stored>,
    kernel: Forward | Submissions | null,
): Stored {
    design();
}

/** [lld] Materialize unsaved inputs in order up to the current count before the next prefix, transfer, protected invocation or a non-positional use. Return the first position still to prepare. */
export function holdInputs(frame: mut<Frame>, inputs: mut<List<Stored>>, first: uint32): uint32 {
    design();
}

/** [lld] Stabilize pending arguments only for a checked bound, visible transfer work, native argument reordering or reuse, or an explicit invoke outcome. Complete bounds before handoff. Invocation remains in a separate failure region. */
export function handoff(
    frame: mut<Frame>,
    source: Source,
    node: Call<Use, Invocation>,
    inputs: mut<List<Stored>>,
    first: uint32,
): void {
    design();
}
