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

    finish(): string {
        design();
    }
}
