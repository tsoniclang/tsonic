import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Mark } from "../tree/mark.js";

export class Writer {
    constructor(home: string) {
        design();
    }

    text(this: mut<Writer>, part: string): void {
        design();
    }

    mark(this: mut<Writer>, number: uint32, mark: Mark | null): void {
        design();
    }

    /** [lld] End the current line without indenting a following empty line. */
    breakLine(this: mut<Writer>): void {
        design();
    }

    line(this: mut<Writer>): void {
        design();
    }

    open(this: mut<Writer>): void {
        design();
    }

    close(this: mut<Writer>): void {
        design();
    }

    finish(this: mut<Writer>): string {
        design();
    }
    paths(): List<string> | null {
        design();
    }
    mappings(this: mut<Writer>): string {
        design();
    }
}
