import { is, move, type owned } from "@platform/core";
import type { InstanceId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { ProviderIssue } from "@program/targets/selection/cycles";
import { type Report, Reports } from "./report.js";
import { selectWithProviders, type Selection, SelectionIssue } from "@program/targets/selection/selection";
import { concat, decimal } from "../platform/format.js";
import { pendingKernel, Providers } from "./links.js";
import type { RustOptions } from "./options.js";
import { OutputStructs } from "./structs.js";

// Native discovery and emission use the same selected positions and type order.
export class Selected {
    readonly selection: Selection;
    readonly providers: Providers;
    readonly idle: InstanceId | null;
    readonly report: Report | null;
    structs: OutputStructs;

    constructor(
        program: Program,
        selection: owned<Selection>,
        providers: owned<Providers>,
        report: Report | null,
        idle: InstanceId | null,
    ) {
        this.idle = idle;
        this.report = report;
        this.structs = new OutputStructs(program, selection);
        this.selection = move(selection);
        this.providers = move(providers);
    }
}

export function selectExports(program: Program, options: RustOptions): Selected | Refusal {
    let reports = new Reports();
    const requests = reports.request(program, options.report, options.executor, options.idle, options.links);
    if (is<Refusal>(requests)) {
        return requests;
    }
    const result = selectWithProviders(program, options.entries, requests);
    if (is<ProviderIssue>(result)) {
        return new Refusal("RUST_LINK", result.reason, null);
    }
    if (is<SelectionIssue>(result)) {
        const at = result.position;
        const message = at === null ? result.reason : concat(result.reason, concat(" at choice ", decimal(at)));
        return new Refusal("RUST_EXPORT", message, null);
    }
    const kernel = pendingKernel(program, result);
    if (kernel !== null) {
        return kernel;
    }
    const report = reports.selected(result);
    if (is<Refusal>(report)) {
        return report;
    }
    const providers = new Providers(result);
    const idle = reports.idle(result);
    return new Selected(program, move(result), move(providers), report, idle);
}
