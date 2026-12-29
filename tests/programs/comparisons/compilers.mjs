import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { frontend } from "../../../compilers/shared/bootstrap/project.mjs";
import { inlineDeclarations, namesOf } from "../../../compilers/shared/bootstrap/statements.mjs";
import { limits } from "../../../compilers/shared/test/cases/read.mjs";

const host = "@tsonic/host";

// Exercise the compiler just built. Only the combined client can emit and run the sum.
const client = (backend, combined) => `import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { loadCompiler } from ${JSON.stringify(pathToFileURL(join(backend, "scripts/load-compiler.mjs")).href)};
const api = await loadCompiler("out");
function check(text) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 10);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "a.ts", new TextEncoder().encode(text));
    api.addRoot(project, "app", "a.ts");
    return api.checkSource(project);
}
const sum = "export function sum(n: int32): int32 { let s = 0; for (let i = 0; i < n; i += 1) s += i * i; return s; }";
const { program } = check(sum);
assert.ok(program);
assert.deepEqual(api.programEntries(program).map(row => row.name), ["sum"]);
const wrong = check(sum.replace("i * i", "i < n"));
assert.equal(wrong.program, null);
assert.equal(wrong.diagnostics.length, 1);
const diagnosticSite = wrong.diagnostics[0].site;
assert.equal(wrong.diagnostics[0].code, "BODY03");
assert.equal(diagnosticSite.start, sum.indexOf("i * i"));
assert.equal(diagnosticSite.end, diagnosticSite.start + "i < n".length);
if (${combined}) {
    const choices = api.createChoices();
    api.selectName(choices, 0, "sum");
    const { request, issue } = api.prepareJavaScript(program, choices);
    assert.equal(issue, null);
    const { project, diagnostic } = api.emitJavaScript(request, api.createOptions(false));
    assert.equal(diagnostic, null);
    for (const { path, text } of project.files) {
        await mkdir(dirname("sum/" + path), { recursive: true });
        await writeFile("sum/" + path, text);
    }
    const entry = project.exports.find(row => row.name === "sum");
    assert.equal((await import("./sum/" + entry.module)).sum(5), 30);
}
`;

// The functions of the platform, as the backend was built with them.
async function platform(backend) {
    const folder = join(backend, "dist/compiler"),
        files = { "out/platform.mjs": await readFile(join(folder, "platform.mjs")) };
    for (const name of await readdir(join(folder, "platform"))) {
        files["out/platform/" + name] = await readFile(join(folder, "platform", name));
    }
    return files;
}

function moduleOf(instance, module, bytes, external) {
    return {
        instance,
        module,
        logical: module,
        path: module,
        bytes: external ? Buffer.from(inlineDeclarations(external).text) : bytes,
    };
}

async function compiler(backend, combined) {
    const { files, spec } = await frontend(undefined, undefined, false),
        { modules: declared } = spec,
        maps = [];
    const modules = files.map(({ path, bytes, external }) => moduleOf(host, path, bytes, external));
    const provided = [...declared],
        roots = [[host, "index.ts"]];
    if (combined) {
        const { target } = await import(pathToFileURL(join(backend, "scripts/target.mjs")));
        const { extend, contracts } = target.today;
        await extend(
            (path, bytes, external) => modules.push(moduleOf(target.instance, path, bytes, external)),
            (specifier, path) => maps.push([target.instance, specifier, [host, path]]),
        );
        provided.push(...contracts);
        roots.push([target.instance, target.target]);
    }
    return {
        modules,
        roots: modules.map(row => [row.instance, row.module]),
        library: true,
        maps,
        limits,
        exports: { roots },
        worker: false,
        providers: provided.flatMap(row =>
            namesOf(row).named.map(({ name }) => ({ source: row.source, symbol: name, specifier: "./platform.mjs" })),
        ),
        files: { ...(await platform(backend)), "client.mjs": client(backend, combined) },
        runs: [{ arguments: ["client.mjs"] }],
    };
}

// The compilers themselves. The backend includes the frontend.
export function compilers(backend) {
    return new Map([
        ["compilers/frontend", () => compiler(backend, false)],
        ["compilers/backend", () => compiler(backend, true)],
    ]);
}
