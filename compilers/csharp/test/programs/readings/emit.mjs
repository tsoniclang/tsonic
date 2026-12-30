import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { adapter, caseEngine } from "../../support/adapter.mjs";
import { names, reading } from "./sources.mjs";

export function compileReading(api, number) {
    const project = api.createProject(false);
    api.limitSource(project, 64, 1_000_000, 100_000, 100);
    api.limitAnalysis(project, 512, 100_000_000, 10_000);
    api.limitEvaluation(project, 1_000_000, 256, 1_000_000);
    const source = reading(number);
    api.addModule(project, "app", "file.ts", Buffer.from(source));
    api.beginAutoImports(project, "app", "tsonic.json", 0, 12);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 1, 11);
    api.addRoot(project, "app", "file.ts");
    if ([4, 9, 14].includes(number)) {
        api.installCaseDriver(project);
    }
    const check = api.checkSource(project);
    assert.ok(check.assembly, JSON.stringify([check.issue, check.limit, check.diagnostics]));
    const { assembly } = check;
    const { program } = assembly;
    const entry = api.programEntries(program).findIndex(row => row.name === names[number]);
    assert.notEqual(entry, -1, "Missing reading root " + names[number]);
    const options = adapter(api).optionsFor(program, true);
    for (const site of api.externals(program)) {
        if (site.instance === "app" && site.source === "file.ts") {
            api.supplySerialSource(program, options, site.id, "CaseProvider", site.name);
        }
    }
    api.selectEntry(options, entry);
    const output = api.emitCSharp(assembly, options);
    assert.equal(output.diagnostic, null, JSON.stringify(output.diagnostic));
    return output.project;
}

// Preserve every file verbatim for review, even if a different reading fails.
export async function readings(outputDirectory) {
    const api = await caseEngine();
    const projects = new Map();
    const failures = [];
    for (let number = 1; number < names.length; ++number) {
        try {
            const output = compileReading(api, number);
            projects.set(number, output);
            if (outputDirectory !== undefined) {
                for (const { path, text } of output.files) {
                    const target = join(outputDirectory, String(number), path);
                    await mkdir(dirname(target), { recursive: true });
                    await writeFile(target, text);
                }
            }
        } catch (error) {
            failures.push(new Error("Reading " + number + " " + names[number], { cause: error }));
        }
    }
    if (failures.length) {
        throw new AggregateError(failures, "C# readings failed");
    }
    return projects;
}
