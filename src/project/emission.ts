import type { Reach } from "@program/targets/reach";
import { applyAttributes } from "../selection/attributes.js";
import { runtimeFiles } from "../runtime/files.js";
import { Runtime } from "../runtime/catalog.js";
import { textData } from "../printer/words.js";
import { messages } from "./messages.js";
import type { Program } from "@program/rows/program";
import { Refusal, unsupported } from "@program/targets/refusal";
import { Layout } from "../layout/layout.js";
import { printTypes } from "../printer/struct.js";
import { emitTypes } from "../emit/types/struct.js";
import { selectLinks } from "../selection/links.js";
import type { Selection } from "../selection/modules.js";
import { emitModule, reserveModule } from "../emit/module.js";
import { printModule } from "../printer/module.js";
import type { CSharpOptions } from "../selection/options.js";
import { CSharpFile } from "./files.js";
import { startModule } from "./start.js";

export class CSharpProject {
    files: CSharpFile[];
    runtime: string[];
    constructor(runtime: owned<string[]>) { this.files = []; this.runtime = move(runtime); }
}

export class CSharpEmission {
    readonly project: CSharpProject | null;
    readonly diagnostic: Refusal | null;

    constructor(project: owned<CSharpProject | null>, diagnostic: Refusal | null) {
        this.project = move(project);
        this.diagnostic = diagnostic;
    }
}

function refused(diagnostic: Refusal): CSharpEmission { return new CSharpEmission(null, diagnostic); }

export function emitProject(program: Program, options: CSharpOptions, selection: Selection): CSharpEmission {
    const reach: borrow<Reach> = selection.reach;
    const adapters = selectLinks(program, reach, options.names);
    if (is<Refusal>(adapters)) return refused(adapters);
    let layout = new Layout(program, options.test);
    let tree = reserveModule(program, reach, layout);
    if (is<Refusal>(tree)) return refused(tree);
    tree.adapters = move(adapters);
    let types = emitTypes(program, layout);
    const missing = emitModule(program, reach, layout, tree);
    if (missing !== null) return refused(missing);
    if (types.count !== layout.structs.count) return refused(unsupported("CSHARP", "late aggregate layout", null));
    const issue = applyAttributes(program, options, layout, tree, types);
    if (issue !== null) return refused(issue);
    let used = new Runtime();
    used.include(tree, types);
    let project = new CSharpProject(runtimeFiles(used));
    if (used.literals.count !== 0 || used.patterns.count !== 0) project.files.add(new CSharpFile("generated/Data0.cs", textData(used.literals, used.patterns)));
    if (used.numbers || used.mutex || used.tables || used.text || used.collections) project.files.add(messages());
    project.files.add(startModule(selection.main, used.tasks, selection.waits));
    project.files.add(new CSharpFile("generated/M0.cs", printModule(tree)));
    if (layout.structs.count !== 0) project.files.add(new CSharpFile("generated/Types0.cs", printTypes(types)));
    return new CSharpEmission(move(project), null);
}
