import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { joined } from "./build.mjs";

const root = new URL("../../", import.meta.url);
const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? fileURLToPath(new URL("src/runtime/", root));
const reader = join(runtime, "reader/files.txt");
// The host and the target share the same Program implementation.
export async function engine() {
    const command = fileURLToPath(new URL("../../scripts/build.mjs", import.meta.url));
    const manifest = process.env.TSONIC_CSHARP_API ?? execFileSync(process.execPath,
        [command, "build", "--cases"], { timeout: 420000, encoding: "utf8" }).trim().split("\n").at(-1);
    const api = Object.create(null);
    for (const row of JSON.parse(readFileSync(manifest, "utf8")).exports) {
        if (row.result !== "Direct" || row.parameters.some(kind => kind !== "Direct"))
            throw Error("Unexpected compiler convention " + row.name);
        const unit = await import(join(dirname(manifest), row.module));
        api[row.name] = unit[row.name];
    }
    return api;
}

export function adapter(api) {
    function selected(program, positions, internalOnly = true) {
        const options = api.createOptions();
        options.identity = "case";
        options.internalOnly = internalOnly;
        if (existsSync(reader)) options.reader = readFileSync(reader, "utf8").split(/\r?\n/).filter(Boolean);
        for (const id of api.externalIds(program)) {
            if (!id.startsWith("boundary#") && id !== "turn#later") continue;
            const name = id.split("#")[1].split("(")[0].split(".").at(-1);
            api.supplySerialSource(program, options, id, "CaseProvider", name);
        }
        for (const position of positions) api.selectEntry(options, position);
        return api.emitCSharp(program, options);
    }
    function emit(program, root, names, source, calls) {
        const positions = [];
        api.programEntries(program).forEach((entry, i) => {
            if (entry.root === root && names.includes(entry.name)) positions.push(i);
        });
        const { project, diagnostic } = selected(program, positions, false);
        if (diagnostic?.code === "CSHARP_EXPORT" && source && calls?.length && names.length === 1 &&
            calls.every(row => row.with?.length === 1 && Array.isArray(row.with[0]) && !row.with[0].length)) {
            return emptyListCall(api, emit, source, names[0], diagnostic);
        }
        return diagnostic === null ? project : { failed: diagnostic.code + " " + diagnostic.message };
    }
    return { selected, emit };
}

export function runAll(rows) {
    const inner = rows.filter(row => row.output.exports.some(entry => entry.emptyList)).map(row => row.name);
    console.log("C# inner calls", inner.length, inner.join(", "));
    const indexed = rows.map((row,id)=>({ ...row,id }));
    const failures = [];
    const results = joined(indexed, (row,result)=>{
        if (result.error) failures.push(row.name + " " + result.error + " in " + result.cwd);
    });
    if (failures.length) throw Error(failures.join("\n"));
    return indexed.map(row=>results.get(row.id).answers);
}

// A caller can supply an empty list without ever materializing an element
// in the CLR. Keep the original declaration and let the shared checker
// validate the actual call, its mutable place and every cleanup edge.
async function emptyListCall(api, emit, project, name, refusal) {
    const ts = createRequire(import.meta.resolve("@tsonic/host/build"))("typescript");
    const [instance, module] = project.roots[0];
    const root = project.modules.find(row => row.instance === instance && row.module === module);
    const file = ts.createSourceFile(root.path, root.text, ts.ScriptTarget.Latest);
    const fn = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name && node.body);
    const input = fn?.parameters[0]?.type;
    if (!fn?.type || fn.parameters.length !== 1 || !input || !ts.isTypeReferenceNode(input) ||
        input.typeName.getText(file) !== "mut" || !ts.isArrayTypeNode(input.typeArguments[0])) {
        return {failed: refusal.code + " " + refusal.message};
    }
    let wrapper = "callWithEmptyList";
    while (root.text.includes(wrapper)) wrapper += "_";
    const result = fn.type.getText(file);
    const text = root.text + `
export function ${wrapper}(): ${result} {
        let items: ${input.typeArguments[0].getText(file)} = [];
        ${result === "void" ? "" : "return "}${name}(items);
    }
`;
    const modules = project.modules.map(row => row !== root ? row : { ...root, text, bytes: Buffer.from(text) });
    const { compiler } = await import(new URL("../test/cases/current.mjs", import.meta.resolve("@tsonic/host/build")));
    const target = compiler(api, emit);
    const source = { ...project, modules };
    const { program, outcome } = target.prepare(source);
    if (!program) return { failed: "Inner call rejected " + JSON.stringify(outcome) };
    const output = await target.emit(source, [{call:wrapper}], program);
    if (output.failed) return output;
    return { ...output, exports: output.exports.map(row => ({ ...row, name, emptyList: true })) };
}
