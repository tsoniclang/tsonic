import { design } from "../design.js";
import type { Providers } from "./providers";
import type { Output } from "@command/output/output";
import type { Program } from "@program/rows/program";
import type { Library } from "../reader/describe";
import type { Item } from "../reader/links";
import { Supplier, type OutputNames } from "../src/selection/names";
import type { CSharpSelection } from "../src/selection/modules";

export function assemblySupplier(row: Item, id: string): Supplier {
    design();
}

export function metadata(modules: Library[], names: mut<OutputNames>): void {
    design();
}

/** [lld] Bind local providers against the existing selection’s demand list. Never reselect from Program. */
export function local(
    program: Program,
    selection: CSharpSelection,
    providers: mut<Providers>,
    names: mut<OutputNames>,
    output: mut<Output>,
): boolean {
    design();
}
