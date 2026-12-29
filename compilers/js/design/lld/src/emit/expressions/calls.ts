/** [lld] Keep argument evaluation, passing rights and actual invocation separate, including for machine and external calls. */
import { design } from "../../../design.js";
import type { Call } from "@core/bodies/expressions";
import type { mut } from "@platform/core";
import type { List } from "@platform/list";
import type { Forward, Invocation, Submissions } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../values/place.js";

/** [lld] Use Invocation.suppliers per formal, keeping null distinct from empty. Commit the receiver and inputs together after all evaluations. Consume exactly the selected duties. */
export function handoff(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, inputs: List<Stored>): void {
    design();
}

/** [lld] Use Invocation.target, signature, device and requiresExecutor. Forward identifies a bound host. Substitute a null kernel handle only at Submissions.launches positions after input preparation. Retain an independent pending task root only with retainsTask. Give retainTask the promise, delivered payload releaser, selected frame admission and executor in that order. Handle the invoke event separately from failed arguments. Capture a returned key before reuse. */
export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    inputs: List<Stored>,
    kernel: Forward | Submissions | null,
): Stored {
    design();
}
