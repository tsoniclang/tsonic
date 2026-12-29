import type { borrow, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Layout } from "../../layout/layout.js";

export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    return selection.body(number, domain);
}

export class Source {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly body: borrow<SelectedBody, body>;
    constructor(program: Program, layout: Layout, body: SelectedBody) {
        this.program = program;
        this.layout = layout;
        this.body = body;
    }
}
