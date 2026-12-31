import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { joined } from "./build.mjs";

const root = new URL("../../", import.meta.url);
const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? fileURLToPath(new URL("runtime/", root));
// The host and the target share the same Program implementation.
const { withCaseDriver, caseFrame } = await import(
    new URL("../test/program/entry/executor.mjs", import.meta.resolve("@tsonic/host/build"))
);

export async function caseEngine() {
    return withCaseDriver(await engine(), caseFrame);
}

export async function engine() {
    const command = fileURLToPath(new URL("../../build/build.mjs", import.meta.url));
    const manifest =
        process.env.TSONIC_CSHARP_API ??
        execFileSync(process.execPath, [command, "build", "--cases"], { timeout: 420000, encoding: "utf8" })
            .trim()
            .split("\n")
            .at(-1);
    const api = Object.create(null);
    for (const { module, name, parameters, result } of JSON.parse(readFileSync(manifest, "utf8")).exports) {
        if (
            typeof module !== "string" ||
            !module.endsWith(".mjs") ||
            module.split("/").some(part => part === "" || part === "." || part === ".." || /[\\:\0]/.test(part)) ||
            result !== "Direct" ||
            parameters.some(kind => kind !== "Direct" && kind !== "Location")
        ) {
            throw Error("Unexpected compiler entry convention " + name);
        }
        const unit = await import(pathToFileURL(join(dirname(manifest), module)));
        const fn = unit[name];
        if (Object.hasOwn(api, name) || typeof fn !== "function") {
            throw Error("Invalid compiler export " + name);
        }
        api[name] = !parameters.includes("Location")
            ? fn
            : (...args) => {
                  const inputs = [];
                  for (let i = 0; i < parameters.length; ++i) {
                      if (parameters[i] === "Location") {
                          inputs.push(args, i);
                      } else {
                          inputs.push(args[i]);
                      }
                  }
                  return fn(...inputs);
              };
    }
    return api;
}

function fixtureMember(site) {
    if (site.instance !== "app") {
        return null;
    }
    if (site.source === "entry") {
        if (site.name === "foreign") {
            return "same";
        }
        if (site.name === "read") {
            return "abs";
        }
    }
    if (site.source !== "native.ts") {
        return null;
    }
    if (site.constructs) {
        return "constructor";
    }
    if (site.declaringClass === null) {
        if (site.name === "get") {
            return "forward";
        }
        if (site.name === "pass") {
            return "same";
        }
    }
    return site.name;
}

export function adapter(api) {
    function optionsFor(program, internalOnly, called = false) {
        const options = api.createOptions();
        options.identity = "case";
        options.internalOnly = internalOnly;
        for (const type of api.externalTypes(program)) {
            if (type.instance === "driver" && type.source === "executor.ts" && type.name === "Executor") {
                api.supplySourceClass(options, type.id, "CaseExecutor");
            } else if (called && type.instance === "app" && type.source === "native.ts" && type.name === "Cell") {
                api.supplySourceClass(options, type.id, "Tsonic.Generated.CaseProvider.Cell");
            }
        }
        for (const site of api.externals(program)) {
            const { id, instance, source, constructs } = site;
            if (instance === "driver" && source === "executor.ts") {
                api.supplySerialSource(program, options, id, "CaseExecutor", constructs ? "constructor" : site.name);
                continue;
            }
            if (instance === "driver" && source === "frame.ts") {
                api.supplySerialSource(program, options, id, "CaseFrames", site.name);
                continue;
            }
            const fixture = called ? fixtureMember(site) : null;
            if (fixture !== null) {
                api.supplySerialSource(program, options, id, "CaseProvider", fixture);
                continue;
            }
            const described = id.startsWith("boundary#");
            const authored =
                instance === "app" && (source === "boundary" || (source === "turn" && site.name === "later"));
            if (!described && !authored) {
                continue;
            }
            const name = described
                ? id.slice("boundary#".length).split("(")[0].split(".").at(-1)
                : constructs
                  ? "constructor"
                  : site.name;
            api.supplySerialSource(program, options, id, "CaseProvider", name);
        }
        return options;
    }
    function selected(assembly, positions, internalOnly = true) {
        const options = optionsFor(assembly.program, internalOnly);
        for (const position of positions) {
            api.selectEntry(options, position);
        }
        return api.emitCSharp(assembly, options);
    }
    function emit(assembly, root, names) {
        const options = optionsFor(assembly.program, false, true);
        for (const name of names) {
            api.selectNamed(options, root, name);
        }
        const { project, diagnostic } = api.emitCSharp(assembly, options);
        return diagnostic === null ? project : { failed: diagnostic.code + " " + diagnostic.message };
    }
    return { selected, emit, optionsFor };
}

export function runAll(rows) {
    const indexed = rows.map((row, id) => ({ ...row, id }));
    const failures = [];
    const results = joined(indexed, (row, result) => {
        if (result.error) {
            failures.push(row.name + " " + result.error + " in " + result.cwd);
        }
    });
    if (failures.length) {
        throw Error(failures.join("\n"));
    }
    return indexed.map(row => results.get(row.id).answers);
}
