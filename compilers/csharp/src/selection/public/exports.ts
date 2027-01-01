import { appendRow } from "@platform/list";
import { Id } from "@base/identity/id";
import type { ModuleKey } from "@source/project";
import { ByName, select, SelectionIssue, type Selection, type Choice } from "@program/targets/publication/select";
import type { Assembly, Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { CSharpOptions } from "../options.js";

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

export function selectExports(assembly: mut<Assembly>, options: CSharpOptions): Selection | Refusal {
    const result = select(assembly, options.entries);
    if (!is<SelectionIssue>(result)) {
        return move(result);
    }
    const position = result.position;
    const where = position === null ? "" : ` at entry ${position}`;
    return new Refusal("CSHARP_EXPORT", result.reason + where, result.site);
}
