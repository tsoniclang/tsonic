// Compiles projects with the released compiler 0.2.0.
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build, outcomeOf } from "../cases/released.mjs";

function bindingsOf(api, program, count, providers) {
    const places = new Map(), place = ({ source, start }) => source + "@" + start;
    for (let i = 0; i < count; i += 1) {
        const site = api.externalSite(program, i);
        if (site !== null) places.set(place(site), i);
    }
    return providers.filter(row => places.has(place(row))).map(({ source, start, revision, specifier, symbol, locations, evidence }) =>
        api.projectProvider(program, places.get(place({ source, start })), revision, specifier, symbol, evidence.artifact, evidence.dependencyClosure,
            evidence.importOnlyRun, evidence.inert, evidence.profile === "NodeWorker", locations));
}

// A root is chosen by its position in the list of roots.
function selections(api, program, result, { roots, exports }) {
    const position = ([instance, module]) => roots.findIndex(row => row[0] === instance && row[1] === module);
    if (Array.isArray(exports)) return exports.map(name => api.compilerSelection(program, 0, name));
    const entries = [];
    for (let i = 0; i < api.entryCount(result); i += 1) {
        for (const root of exports.roots.map(position)) {
            if (api.publicEntry(program, i, root) !== null) entries.push(api.compilerSelection(program, root, api.entryName(result, i)));
        }
    }
    return entries;
}

export async function released(folder) {
    const load = name => import(pathToFileURL(join(resolve(folder), "dist", name)));
    const [api, { publish }] = await Promise.all([load("index.js"), load("publish.js")]);
    return {
        prepare: project => build(api, project),
        check: input => api.checkSource(input),
        outcome: (result, project) => outcomeOf(api, result, project),
        accepted: result => api.outcomeKind(result) === "Accepted",
        emit(result, project) {
            const { providers, worker } = project;
            const program = api.checkedProgram(result);
            const options = api.projectOptions(bindingsOf(api, program, api.declarationCount(result), providers),
                selections(api, program, result, project), worker, []);
            const { project: output, diagnostic } = api.emitJavaScript(program, options);
            if (output === null) return { refused: diagnostic.code, message: diagnostic.message };
            return { exports: output.exports, publish: path => publish(path, output, worker, binding => api.bindingSite(program, binding)) };
        },
    };
}
