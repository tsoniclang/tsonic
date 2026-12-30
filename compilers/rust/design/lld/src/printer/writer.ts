/** [lld]
 * Owns: The growing text with its indentation.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import type { List } from "@platform/list";
import type { Authored } from "./files.js";
import { design } from "../../design.js";
import { type mut, type uint32 } from "@platform/core";

export class Writer {
    authored: List<Authored>;
    lineNumber: uint32;
    /** [lld] The active native Result label while printing the corresponding protected block. */
    forwarding: uint32 | null;
    depth: uint32;
    surface: boolean;
    direct: boolean;
    ownsExecutor: boolean;
    /** [lld] A Finish here breaks out of the eager prefix with its ready delivery. */
    inPrefix: boolean;
    /** [lld] A Finish here breaks out of a body that never waits, with the delivery itself. Set by module for a ready task. */
    inReady: boolean;

    constructor() {
        design();
    }

    /** [lld] Reserve the name of the implicit final parameter. Keep subsequent text in one routine-local fragment. */
    beginExecutor(this: mut<Writer>): void {
        design();
    }

    /** [lld] Supply the executor name only if the body actually used that input. Append its fragment once. */
    endExecutor(this: mut<Writer>): void {
        design();
    }

    /** [lld] Write the name for a native use of the executor, including ownership copies. */
    executorName(this: mut<Writer>): void {
        design();
    }

    /** [lld] Write the incoming executor as a loan. */
    executor(this: mut<Writer>): void {
        design();
    }

    text(this: mut<Writer>, part: string): void {
        design();
    }

    line(this: mut<Writer>): void {
        design();
    }

    finish(): string {
        design();
    }
}
