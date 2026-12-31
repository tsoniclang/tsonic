import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Execution, Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import type { Suspension } from "@program/targets/control/events";

/** [lld] Select ReadyTask if a task has no remaining native Await expression, otherwise AsyncTask. Read only the emitted await instructions, never inspect another body. Keep canSuspend for the shared storage guarantees. Select a sequence by its emitted offer or outstanding request. Keep only the request mode on the two sequence forms. Routine.unopened names the unique close block. Bindings already carry suspended storage. */
export function execution(source: Source, routine: Routine): Execution {
    design();
}

/** [lld] At Suspension.point emit a consuming read of a proven immediate job, otherwise a native await. Use the checked owner transfer, reject a pending task in the immediate read, and take the CLR result or fault there. Protect either operation at this same point. The child owner detaches on close. Select the gated producer for an outstanding child or held offer. Send a successful value to resume once. */
export function suspend(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, job: boolean): uint32 {
    design();
}

/** [lld] On successful wait apply point.completed after delivery and then resume.completed. Keep the CLR value only across residual work. A request postpones point.completed until it actually has an item. Failure and close bypass success. */
export function resume(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): uint32 {
    design();
}
