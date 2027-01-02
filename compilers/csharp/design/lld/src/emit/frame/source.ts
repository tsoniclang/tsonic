import { design } from "../../design.js";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { WrittenDefinition } from "@program/targets/needs/supply";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";

/** [lld] Immutable compilation inputs for one definition. The body is that of the written definition, for functions and arrows. */
export class Source {
    readonly program: borrow<Program, program>;
    readonly body: borrow<SelectedBody, body>;
    readonly layout: borrow<Layout, layout>;
    readonly cleanup: Cleanup;
    readonly written: borrow<WrittenDefinition, written>;

    /** [lld] Use the representation chosen before this body, without taking a second mutable loan. */
    constructor(program: Program, written: WrittenDefinition, layout: Layout, cleanup: owned<Cleanup>) {
        design();
    }
}
