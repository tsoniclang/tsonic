import type { Id } from "@base/identity/id";
import type { Binding } from "../../tree/binding.js";
import type { Program } from "@program/rows/program";
import type { borrow } from "@platform/core";
import type { Layout } from "../../layout/layout.js";

// The program and the answers about its types.
export class Closed {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;

    readonly executor: Id<Binding> | null;

    constructor(program: Program, layout: Layout, executor: Id<Binding> | null) {
        this.program = program;
        this.layout = layout;
        this.executor = executor;
    }
}
