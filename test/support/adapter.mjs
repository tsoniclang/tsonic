import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile, loadCompiler, targetInputs } from "@tsonic/host/build";
import { application } from "./project.mjs";

const root = new URL("../../", import.meta.url);
const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? fileURLToPath(new URL("src/runtime/", root));
const reader = join(runtime, "reader/files.txt");
const staging = () => {
    mkdirSync(".temp", { recursive: true });
    return mkdtempSync(resolve(".temp/case-"));
};

// The host and the target share the same Program implementation.
export async function engine() {
    const folder = staging(), directory = join(folder, "compiler");
    await compile(directory, folder, {
        bootstrap: "sha512-/k8CRiofrOlihJ9TpxLUo8OscfWUnYDb1yuzSTvTWq/aNxQLVeQLLvVfzuDv4QuRqiTg6eDSTboIi6HM6rAT/A==",
        instance: "@tsonic/csharp", ...targetInputs(root), target: "src/index.ts",
    });
    return loadCompiler(directory);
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

function install(cwd, path, write) {
    if (!/^[A-Za-z0-9_./-]+\.cs$/.test(path) || path.startsWith("/") || path.split("/").includes(".."))
        throw Error("Invalid project path " + path);
    const destination = join(cwd, path);
    mkdirSync(dirname(destination), { recursive: true });
    write(destination);
}

function build(output, calls) {
    const cwd = staging();
    application(cwd);
    for (const { path, text } of output.files)
        install(cwd, path, destination => writeFileSync(destination, text, { flag: "wx" }));
    for (const path of output.runtime)
        install(cwd, "runtime/" + path, destination => copyFileSync(join(runtime, path), destination));
    copyFileSync(new URL("Caller.cs", import.meta.url), join(cwd, "Caller.cs"));
    const inputs = calls.map(row => {
        const entries = output.exports.filter(item => item.name === row.call);
        if (entries.length !== 1) throw Error("Expected one entry for " + row.call);
        return { owner: entries[0].owner, name: row.call, args: row.with ?? [] };
    });
    writeFileSync(join(cwd, "calls.json"), JSON.stringify({ host: output.host, inputs }));
    execFileSync("dotnet", ["build", "Example.csproj", "-m:1", "--nologo"], { cwd, timeout: 120000 });
    return cwd;
}

export function runAll(rows) {
    return rows.map(({ name, calls, output }) => {
        try {
            const cwd = build(output, calls);
            execFileSync("dotnet", ["bin/Debug/net11.0/Example.dll"], { cwd, timeout: 30000 });
            return JSON.parse(readFileSync(join(cwd, "answers.json"), "utf8"));
        } catch (error) { throw Error(name + " " + error.message + "\n" + (error.stdout ?? ""), { cause: error }); }
    });
}

export function check({ project, diagnostic }) {
    if (diagnostic !== null) return diagnostic.code + " " + diagnostic.message;
    build(project, []);
    return null;
}
