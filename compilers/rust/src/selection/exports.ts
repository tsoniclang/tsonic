import type { borrow } from "@platform/core";
import { type Assembly } from "@program/rows/program";
import { is, move, type mut, type owned } from "@platform/core";

import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";

import { select, type Selection, SelectionIssue } from "@program/targets/publication/select";
import { concat, decimal } from "../platform/format.js";
import { pendingKernel, Providers } from "./links.js";
import type { RustOptions } from "./options.js";
import { OutputStructs } from "./structs.js";

// Native discovery and emission use the same selected positions and type order.
export class Selected {
    readonly selection: Selection;
    readonly providers: Providers;
    structs: OutputStructs;

    constructor(program: Program, selection: owned<Selection>, providers: owned<Providers>) {
        this.structs = new OutputStructs(program, selection);
        this.selection = move(selection);
        this.providers = move(providers);
    }
}

export function selectExports(assembly: mut<Assembly>, options: RustOptions): Selected | Refusal {
    const result = select(assembly, options.entries);
    const program: borrow<Program> = assembly.program;
    if (is<SelectionIssue>(result)) {
        const at = result.position;
        const message = at === null ? result.reason : concat(result.reason, concat(" at choice ", decimal(at)));
        return new Refusal("RUST_EXPORT", message, null);
    }
    const kernel = pendingKernel(program, result);
    if (kernel !== null) {
        return kernel;
    }
    const providers = new Providers(result);
    return new Selected(program, move(result), move(providers));
}
