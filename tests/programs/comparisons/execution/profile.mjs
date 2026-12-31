// Time by stage of the compiler, from the samples of the profiler.
import { readdir, readFile } from "node:fs/promises";
import { Session } from "node:inspector/promises";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontend = fileURLToPath(new URL("../../../../compilers/shared/src/", import.meta.url));
// Their time counts to the stage that calls them.
const shared = new Set(["base", "platform", "types", "core", "diagnostics", "backend tree", "backend runtime"]);
const collector = "garbage collection";

async function sourcesOf(folder, prefix) {
    const paths = (await readdir(folder, { recursive: true })).filter(path => path.endsWith(".ts")).sort();
    return await Promise.all(
        paths.map(async path => {
            const text = await readFile(join(folder, path), "utf8");
            const names = [
                ...text.matchAll(
                    /^(?:export )?(?:abstract )?(?:function|class) (\w+)|^ {4}(?:private |static )*(\w+)(?:<[^(]*>)?\(/gm,
                ),
            ].map(([, one, other]) => one ?? other);
            return {
                stage: path.includes("/") ? prefix + path.split("/")[0] : prefix + "interface",
                names: new Set(names),
            };
        }),
    );
}

// The generated compiler may number duplicate names with an underscore or a dollar sign.
const declares = ({ names }, name) => names.has(name) || names.has(name.replace(/[$_]\d+$/, ""));

// The stage of each module of a compiler: the file that declares everything in it. Names that were made have a `$` first.
export function owners(modules, sources) {
    const result = new Map();
    for (const { path, text } of modules) {
        const names = [...text.matchAll(/^(?:export )?(?:async )?function (\S+?)\(/gm)]
            .map(found => found[1])
            .filter(name => !name.startsWith("$"));
        const possible = sources.filter(source => names.length > 0 && names.every(name => declares(source, name)));
        if (possible.length > 0) {
            result.set(path, possible.reduce((best, next) => (next.names.size < best.names.size ? next : best)).stage);
        }
    }
    return result;
}

async function load(backend) {
    const compiled = join(backend, "dist/compiler");
    const paths = (await readdir(compiled, { recursive: true }))
        .filter(path => path.endsWith(".mjs") && !path.startsWith("platform/") && path !== "platform.mjs")
        .sort();
    const modules = await Promise.all(
        paths.map(async path => ({
            path: pathToFileURL(join(compiled, path)).href,
            text: await readFile(join(compiled, path), "utf8"),
        })),
    );
    return owners(modules, [
        ...(await sourcesOf(frontend, "")),
        ...(await sourcesOf(join(backend, "src"), "backend ")),
    ]);
}

// The time of each stage in milliseconds. A sample belongs to the first stage on its stack that is not shared.
export function divided({ nodes, samples, timeDeltas }, stageOf) {
    const byId = new Map(nodes.map(node => [node.id, node])),
        parents = new Map(),
        stages = new Map(),
        times = {};
    for (const node of nodes) {
        for (const child of node.children ?? []) {
            parents.set(child, node.id);
        }
    }
    function stage(id) {
        if (stages.has(id)) {
            return stages.get(id);
        }
        const { functionName, url } = byId.get(id).callFrame,
            own = stageOf.get(url) ?? stageOf.get(basename(url));
        const result =
            functionName === "(garbage collector)"
                ? collector
                : own !== undefined && !shared.has(own)
                  ? own
                  : parents.has(id)
                    ? stage(parents.get(id))
                    : "other";
        stages.set(id, result);
        return result;
    }
    for (const [i, id] of samples.entries()) {
        if (byId.get(id).callFrame.functionName !== "(idle)") {
            times[stage(id)] = (times[stage(id)] ?? 0) + timeDeltas[i] / 1000;
        }
    }
    return times;
}

let known = null;

export async function sampled(backend, run) {
    known ??= await load(backend);
    const session = new Session();
    session.connect();
    await session.post("Profiler.enable");
    await session.post("Profiler.setSamplingInterval", { interval: 200 });
    await session.post("Profiler.start");
    try {
        const value = await run();
        const { profile } = await session.post("Profiler.stop");
        return { value, stages: divided(profile, known), profile };
    } finally {
        session.disconnect();
    }
}
