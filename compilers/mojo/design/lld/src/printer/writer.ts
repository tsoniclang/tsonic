import type { List } from "@platform/list";
import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";

export class Writer {
    depth: uint32;

    constructor() {
        design();
    }

    text(this: mut<Writer>, part: string): void {
        design();
    }

    line(this: mut<Writer>): void {
        design();
    }

    /** [lld] Print each leading line with a Mojo comment marker and the next line at the same depth. */
    before(this: mut<Writer>, lines: List<string>): void {
        design();
    }
    /** [lld] Print the first trailing line behind its owner and continue at the same depth. */
    after(this: mut<Writer>, lines: List<string>): void {
        design();
    }
    finish(this: mut<Writer>): string {
        design();
    }
}
