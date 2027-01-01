import { design } from "../../design.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";

/** [lld] Immutable compilation inputs for one definition. */
export class Source {
    readonly program: borrow<Program, program>;
    readonly body: borrow<SelectedBody, body>;
    readonly layout: borrow<Layout, layout>;
    readonly cleanup: Cleanup;

    /** [lld] Use the representation chosen before this body, without taking a second mutable loan. */
    constructor(program: Program, body: SelectedBody, layout: Layout, cleanup: owned<Cleanup>) {
        design();
    }
}
