import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { compileClient } from "../../compilers/shared/bootstrap/build.mjs";

// Compile the reader together with the frontend. A tool does this once and keeps the result.
process.chdir(fileURLToPath(new URL("../../", import.meta.url)));
const api = await compileClient("docs/examples/inspect.ts", { roots: ["compilers/shared/src/index.ts"] });

const project = api.createProject(true);
api.limitSource(project, 8, 65536, 10000, 20);
api.limitAnalysis(project, 256, 1000000, 256);
api.limitEvaluation(project, 10000, 64, 1000000);
const texts = new Map();
for (const name of ["main.ts", "tick.ts"]) {
    const bytes = await readFile(new URL(name, import.meta.url));
    texts.set(name, bytes.toString());
    api.addModule(project, "pixels", name, bytes);
}
api.addRoot(project, "pixels", "main.ts");

const { assembly, issue, diagnostics, limit } = api.checkSource(project);
if (assembly !== null) {
    const { program } = assembly;
    console.log("Functions:", api.functionNames(program).join(", "));
    const modules = api.programModules(program);
    for (const { from, to, module, start, end } of api.changedArguments(program)) {
        console.log(from, "lends", texts.get(modules[module].module).slice(start, end), "to", to);
    }
} else {
    process.exitCode = 1;
    if (issue !== null) {
        console.error(issue.code, issue.field);
    } else if (limit !== null) {
        console.error("Limit of", limit.dimension);
    } else {
        for (const { code, site } of diagnostics) {
            console.error(site.path, site.line + 1, site.column + 1, code);
        }
    }
}
