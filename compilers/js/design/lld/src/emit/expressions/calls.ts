import { design } from "../../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { Call } from "@core/bodies/expressions";
import type { mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../frame/address.js";
import type { IdList } from "@base/identity/list";
import type { Statement } from "../../tree/statement.js";

/** [lld] Read the selected slot from the closed interface layout. A direct method uses its native property, a unique free function takes the explicit receiver. */
export function directSlot(source: Source, call: Call<Use, Invocation>): InstanceId | null {
    design();
}

/** [lld] Keep argument evaluation, passing rights and actual invocation separate, including for machine and external calls. */
/** [lld] Read the kernel of use.expression. Use Invocation.target, signature, device and requiresExecutor. For a selected external adapter use needsExecutorExternal for its caller loan. Keep runtime operations on the declared ABI. For DispatchSlot use receiver on the evaluated view with takesPlace at signature input zero, including its key before the remaining arguments. Forward identifies a bound host. Substitute a null kernel handle only at Submissions.launches positions after input preparation. Retain an independent pending task root only with retainsTask. Give retainTask the promise, delivered payload releaser, selected frame admission and executor in that order. Handle the invoke event separately from failed arguments. Capture a returned key before reuse. */
export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    inputs: List<Stored>,
    use: Use,
): Stored {
    design();
}

/** [lld] Write the statements of the next operand. They come after the earlier inputs, so those get names first. An input that only reads stays in its place if the statements only check. Return the first position still to prepare. */
export function passInputs(
    frame: mut<Frame>,
    inputs: mut<List<Stored>>,
    first: uint32,
    prefix: IdList<Statement>,
): uint32 {
    design();
}

/** [lld] Materialize unsaved inputs in order up to the current count before a transfer, a protected invocation or a non-positional use. Return the first position still to prepare. */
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
