import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Routines } from "../../layout/generic/routines.js";
import type { Shapes } from "../../layout/size.js";
import type { Selection } from "@program/targets/publication/select";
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

export function externalExecutor(
    program: Program,
    selected: Selection,
    routines: Routines,
    key: Id<ExternalKey>,
): boolean {
    design();
}

/** [lld] Use needsExecutorExternal for generated adapter signatures. Supply the provider caller and callback capabilities directly from the selected external rules. A receiver input takes the executor of its receiver. Plain jobs use the dispatch without an executor argument, including when other suppliers widen the signature. Shared selection supplies the launch for demanded jobs. */
export function adapterInputs(shapes: Shapes, type: string, row: mut<Adapter>): void {
    design();
}

/** [lld] Select the callable or requirement executor on its own dispatch before publication. */
export function dispatchInput(program: Program, selected: Selection, type: string, row: mut<Dispatch>): void {
    design();
}
