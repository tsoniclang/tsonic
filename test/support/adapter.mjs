import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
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
    function selected(program, positions) {
        const options = api.createOptions();
        options.identity = "case";
        if (existsSync(reader)) options.reader = readFileSync(reader, "utf8").split(/\r?\n/).filter(Boolean);
        for (const position of positions) api.selectEntry(options, position);
        return api.emitCSharp(program, options);
    }
    function emit(program, root, names) {
        const positions = [];
        api.programEntries(program).forEach((entry, i) => {
            if (entry.root === root && names.includes(entry.name)) positions.push(i);
        });
        const { project, diagnostic } = selected(program, positions);
        return diagnostic === null ? project : { failed: diagnostic.code + " " + diagnostic.message };
    }
    return { selected, emit };
}

export function runAll(rows) {
    const indexed = rows.map((row,id)=>({ ...row,id }));
    const failures = [];
    const results = joined(indexed, (row,result)=>{
        if (result.error) failures.push(row.name + " " + result.error + " in " + result.cwd);
    });
    if (failures.length) throw Error(failures.join("\n"));
    return indexed.map(row=>results.get(row.id).answers);
}

export function check({ project, diagnostic }) {
    if (diagnostic !== null) return diagnostic.code + " " + diagnostic.message;
    const row = {id:0,name:"root",calls:[],output:project};
    return joined([row],()=>{}).get(0).error ?? null;
}
