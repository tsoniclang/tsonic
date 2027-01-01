import type { Cleanup, End } from "@program/targets/control/cleanup";
/** [lld] Lend the selected body and native layout for one emission. */
import { design } from "../../../design.js";
import type { owned, borrow, mut, uint32 } from "@platform/core";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { BindingRef } from "@core/bodies/structure";
import type { Program } from "@program/rows/program";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Layout } from "../../layout/layout.js";

/** [lld] Read selection.body once for this number and domain, using the dense selected device number for a device. Preserve its stamp through all local reads. */
export function selectedBody(selection: Selection, number: uint32, domain: Domain): borrow<SelectedBody, selection> {
    design();
}

/** [lld] One invocation of the writer, independent of all other selections and domains. */
export class Source {
    /** [lld] Resolve only global data, constants, types and the declared ABI. */
    readonly program: borrow<Program, program>;
    /** [lld] Native representations and closed selected facts. */
    readonly layout: borrow<Layout, layout>;
    /** [lld] Root, signature, named bindings, occurrences and suspension contract. */
    readonly body: borrow<SelectedBody, body>;
    /** [lld] Own one read-only cleanup projection per routine. Keep it independent of mutations to the tree and guard stack. */
    readonly cleanup: Cleanup;
    /** [lld] Bind all three loans for the duration of this emission. */
    constructor(program: Program, layout: Layout, body: SelectedBody, cleanup: owned<Cleanup>) {
        design();
    }

    /** [lld] Whether the cleanup projection has an end of a value in this binding. Read the regions and general steps once. */
    ends(id: BindingRef): boolean {
        design();
    }
}

/** [lld] Note the binding whose value this step ends. */
function mark(found: mut<Uint32Vector>, work: End): void {
    design();
}

/** [lld] Collect the bindings with an end of a value from the ordered regions and the general actions. */
function endings(cleanup: Cleanup, count: uint32): Uint32Vector {
    design();
}
