import { applyAttributes } from "../selection/attributes.js";
import { runtimeFiles } from "../runtime/files.js";
import { Runtime } from "../runtime/catalog.js";
import { textData } from "../printer/words.js";
import { messages } from "./messages.js";
import { rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Reach } from "@program/targets/reach";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import { kindVoid, kindTask } from "@types/domains/domains";
import { Layout } from "../layout/layout.js";
import { printTypes } from "../printer/struct.js";
import { emitTypes } from "../emit/types/struct.js";
import { emitModule } from "../emit/module.js";
import { printModule } from "../printer/module.js";
import { selectExports } from "../selection/exports.js";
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

export function emitProject(program: Program, options: CSharpOptions): CSharpEmission {
    const entries = selectExports(program, options);
    if (is<Refusal>(entries)) return refused(entries);
    const main = rowAt(entries, 0).instance;
    const instance = program.rows.instances.at(main);
    const result = instance.signature.result;
    const waits = program.types.kind(result).same(kindTask);
    if (!program.types.kind(waits ? program.types.argument(result, 0) : result).same(kindVoid) || instance.signature.inputs.count !== 0) {
        return refused(unsupported("CSHARP", "entry other than main(): void or Task<void>", siteOf(program, instance.origin)));
    }
    const reach = new Reach(program, entries);
    if (reach.externals.count() !== 0) {
        return refused(unsupported("CSHARP", "native call", siteOf(program, rowAt(reach.origins, 0))));
    }
    let layout = new Layout(program, options.test);
    let tree = emitModule(program, reach, layout);
    if (is<Refusal>(tree)) return refused(tree);
    let types = emitTypes(program, layout);
    const issue = applyAttributes(program, options, layout, tree, types);
    if (issue !== null) return refused(issue);
    let used = new Runtime();
    used.include(tree, types);
    let project = new CSharpProject(runtimeFiles(used));
    if (used.literals.count !== 0 || used.patterns.count !== 0) project.files.add(new CSharpFile("generated/Data0.cs", textData(used.literals, used.patterns)));
    if (used.numbers || used.mutex || used.tables || used.text || used.collections) project.files.add(messages());
    project.files.add(startModule(main.position, used.tasks, waits));
    project.files.add(new CSharpFile("generated/M0.cs", printModule(tree)));
    if (layout.structs.count !== 0) project.files.add(new CSharpFile("generated/Types0.cs", printTypes(types)));
    return new CSharpEmission(move(project), null);
}
