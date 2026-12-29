import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Cleanup } from "@program/targets/control/cleanup";
import { move, type owned } from "@platform/core";
import type { borrow, uint32 } from "@platform/core";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";

export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    return selection.body(number, domain);
}

export class Source {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly body: borrow<SelectedBody, body>;
    readonly cleanup: Cleanup;
    constructor(program: Program, layout: Layout, body: SelectedBody, cleanup: owned<Cleanup>) {
        this.program = program;
        this.layout = layout;
        this.body = body;
        this.cleanup = move(cleanup);
    }
}
