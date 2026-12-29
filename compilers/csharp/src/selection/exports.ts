import { ProviderIssue } from "@program/targets/selection/cycles";
import { checkRequests, providerProblem, requests } from "./runtime/executor.js";
import { appendRow } from "@platform/list";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import {
    ByName,
    selectWithProviders,
    SelectionIssue,
    type Selection,
    type Choice,
} from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { CSharpOptions } from "./options.js";

// A command path identifies the root. The shared selection resolves its exported name.
export function selectName(
    program: Program,
    options: mut<CSharpOptions>,
    module: string,
    name: string,
): Refusal | null {
    for (let i: uint32 = 0; i < program.modules(); i += 1) {
        const id = new Id<ModuleKey>(i);
        const root = program.module(id);
        if (root.packageInstance !== "project" || root.name !== module) {
            continue;
        }
        appendRow<Choice>(options.entries, new ByName(id, name));
        return null;
    }
    return new Refusal("CSHARP_EXPORT", "Unknown project module " + module, null);
}

export function selectExports(program: Program, options: CSharpOptions): Selection | Refusal {
    let adapters = new Map<uint32, uint32>();
    const providers = requests(program, options.broker, options.reports, adapters, options.events);
    const result = selectWithProviders(program, options.entries, providers);
    if (is<ProviderIssue>(result)) {
        return providerProblem(program, result);
    }
    if (!is<SelectionIssue>(result)) {
        const problem = checkRequests(program, result, adapters, options.reports);
        if (problem !== null) {
            return problem;
        }
        return move(result);
    }
    const position = result.position;
    const where = position === null ? "" : ` at entry ${position}`;
    return new Refusal("CSHARP_EXPORT", result.reason + where, null);
}
