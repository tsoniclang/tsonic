import type { Program } from "@program/rows/program";
import type { borrow } from "@platform/core";
import type { Layout } from "../../layout/layout.js";

// The program and the answers about its types.
export class Closed {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;

    constructor(program: Program, layout: Layout) {
        this.program = program;
        this.layout = layout;
    }
}
