import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";

export class Source {
    readonly program: borrow<Program, program>;
    readonly body: borrow<SelectedBody, body>;
    readonly layout: borrow<Layout, layout>;
    readonly cleanup: Cleanup;

    constructor(program: Program, body: SelectedBody, layout: Layout, cleanup: owned<Cleanup>) {
        this.program = program;
        this.body = body;
        this.layout = layout;
        this.cleanup = move(cleanup);
    }
}
