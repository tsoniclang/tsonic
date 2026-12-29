import { addFrame, addExecutor } from "../../../../shared/test/program/entry/executor.mjs";
import { mkdtemp, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { accepted, collect, emitted, prepared, providers, write } from "../../../build/project.mjs";
import { names, reading } from "./sources.mjs";

export async function compileReading(api, number) {
    const root = { instance: "app", module: "file.ts", bytes: Buffer.from(reading(number)), autoImport: ["lang:all"] };
    const drivers = number === 4 || number === 9 || number === 14 ? registerDrivers : undefined;
    const input = await collect(api, false, [root], { drivers });
    const assembly = accepted(api, input);
    const choices = api.createChoices();
    api.selectName(choices, 0, names[number]);
    const request = prepared(api, assembly, choices);
    const options = api.createOptions(false);
    for (const { id, name } of providers(api, request)) {
        api.linkFunction(options, id, "native", api.libraryExport("./boundary.mjs", "named", name));
    }
    return emitted(api, request, options);
}

export async function loadReading(number, project) {
    const directory = await mkdtemp(resolve(".temp/reading-"));
    const output = join(directory, "out");
    const fixture = await readFile(new URL("../../support/boundary.mjs", import.meta.url));
    await write(output, project, { runtime: resolve("runtime"), extra: new Map([["boundary.mjs", fixture]]) });
    const name = names[number];
    const row = project.exports.find(entry => entry.name === name);
    const module = await import(pathToFileURL(join(output, row.module)));
    return module[name];
}

function registerDrivers(api, project) {
    addFrame(api, project);
    addExecutor(api, project);
}
