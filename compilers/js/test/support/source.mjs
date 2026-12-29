import * as api from "@tsonic/javascript";
import { accepted, collect, emitted, prepared, providers } from "../../build/project.mjs";
import { store } from "./build.mjs";

// A single library root. Only declared functions are supplied by the test.
export async function checked(text, rules) {
    const named = rules ? Object.entries(rules) : null;
    const root = { instance: "app", module: "main.ts", bytes: Buffer.from(text), named };
    return accepted(api, await collect(api, false, [root], {}));
}

export function selected(program, names) {
    const choices = api.createChoices();
    if (names) {
        for (const name of names) {
            api.selectName(choices, 0, name);
        }
    } else {
        for (const [position] of api.programEntries(program).entries()) {
            api.selectEntry(choices, position);
        }
    }
    return prepared(api, program, choices);
}

export async function compile(source, { names, rules, worker = false } = {}) {
    const program = await checked(source, rules);
    const request = selected(program, names);
    const options = api.createOptions(worker);
    for (const { id, name } of providers(api, request)) {
        api.linkFunction(options, id, "native", "../provided.mjs", "named", name);
    }
    return emitted(api, request, options);
}

export async function run(source, { provided, ...options } = {}) {
    const project = await compile(source, options);
    const locate = await store(project, provided ? { "provided.mjs": provided } : {});
    const path = locate(project.exports[0].module);
    const text = project.files.map(file => file.text).join("\n");
    return { project, api: await import(path), text, path, locate };
}

// The same numbers in every run.
export function* random(seed) {
    for (let state = seed >>> 0; ;) {
        state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
        yield (state ^ (state >>> 13)) >>> 0;
    }
}
