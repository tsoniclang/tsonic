/** [lld]
 * Owns: The growing text with its indentation.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut, type uint32 } from "@platform/core";

export class Writer {
    depth: uint32;
    surface: boolean;
    direct: boolean;
    ownsExecutor: boolean;

    constructor() {
        design();
    }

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
