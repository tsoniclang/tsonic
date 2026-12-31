import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { Publication } from "../../tree/publication.js";
import type { Dispatch } from "../../tree/tree.js";
import type { Adapter } from "../../tree/binding.js";

/** [lld] Finalize public bridges with the already selected executor and root admission convention. */
export function executorInputs(
    selected: Selection,
    type: string,
    admission: boolean,
    exports: mut<Publication[]>,
): void {
    design();
}

/** [lld] Use needsExecutorExternal for generated adapter signatures. Supply the provider caller and callback capabilities directly from the selected external rules. A receiver input takes the executor of its receiver. A fresh input needs none from the caller: the calling convention of its type can still have an executor, which the adapter then fills with null, because the selected launch has already enclosed every job that reads one. */
export function adapterInputs(program: Program, selected: Selection, type: string, row: mut<Adapter>): void {
    design();
}

/** [lld] Select the callable or requirement executor on its own dispatch before publication. */
export function dispatchInput(program: Program, selected: Selection, type: string, row: mut<Dispatch>): void {
    design();
}
