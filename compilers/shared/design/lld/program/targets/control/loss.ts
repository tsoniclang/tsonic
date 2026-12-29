/** [lld] Project the first certain ordinary loss of an owned task. */
import { design } from "../../../design.js";
import type { TaskFields } from "../selection/task-fields.js";
import type { TaskLoss } from "./bodies.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Inspect possible ordinary starts and their ordered work. Ignore unproved
 * guards, partial remainders, closing and raising. Include a displaced owned
 * result. Preserve the losing operation site and the unique task creation or
 * mandatory field declaration, including a related site from a different module.
 */
export function taskLoss(view: Observations, fields: TaskFields): TaskLoss | null {
    design();
}
