import type { Program } from "@program/rows/program";
import { move, type owned, type borrow, type uint32 } from "@platform/core";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";

export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    return selection.body(number, domain);
}

export class Reading {
    readonly program: borrow<Program, program>;
    readonly body: borrow<SelectedBody, body>;
    readonly cleanup: Cleanup;
    constructor(program: Program, body: SelectedBody, cleanup: owned<Cleanup>) {
        this.program = program;
        this.body = body;
        this.cleanup = move(cleanup);
    }
}
