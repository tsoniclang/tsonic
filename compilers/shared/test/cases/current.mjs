// The interface of the compiler in this repository. `api` has its functions, also if a package with a backend offers them.
import * as host from "@tsonic/host";
import { describe, state } from "../../bootstrap/statements.mjs";
import { callAll } from "./emitted.mjs";
import { excerpt } from "./text.mjs";
import { limits as defaultLimits } from "./read.mjs";

export function build(
    api,
    { modules, roots, library, maps, limits, refuseStart = false, ambients = [], libraries = [], statements = [] },
) {
    const project = api.createProject(!library);
    api.limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    api.limitAnalysis(project, limits.depth, limits.work, limits.instances);
    api.limitEvaluation(project, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    for (const row of modules) {
        if (row.form) {
            api.addForm(project, row.instance, row.module, row.bytes);
        } else {
            api.addModule(project, row.instance, row.module, row.bytes);
        }
        api.nameModule(project, row.logical, row.logical, row.path);
    }
    for (const [instance, module] of roots) {
        api.addRoot(project, instance, module);
    }
    for (const [owner, specifier, [instance, module]] of maps) {
        api.mapModule(project, owner, specifier, instance, module);
    }
    const explicit = new Set();
    for (const { instance, specifier, path, start, end } of ambients) {
        if (!explicit.has(instance)) {
            api.beginAutoImports(project, instance, path, start, end);
            explicit.add(instance);
        }
        if (specifier !== null) {
            api.useAmbient(project, instance, specifier, path, start, end);
        }
    }
    // Case drivers contribute sources. A library description seals the
    // source inputs. Exact-budget cases must measure only their own inputs.
    if (api.installCaseDriver && Object.keys(defaultLimits).every(key => limits[key] === defaultLimits[key])) {
        api.installCaseDriver(project, refuseStart);
    }
    const endings = new Set(libraries.flatMap(row => (row.ending === undefined ? [] : [row.ending])));
    for (const ending of endings) {
        api.nativeEnding(project, ending);
    }
    // The answer of a target comes after everything else.
    for (const row of libraries) {
        describe(api, project, row);
    }
    state(api, project, statements);
    return project;
}

// A place in a text of `code` has what stands there too.
const inText = ({ text, start, end }) => ({ text: { at: excerpt(text, start, end), start, end } });
const place = ({ instance, module, start, end, text }) => ({
    module: [instance, module],
    start,
    end,
    ...(text === null ? {} : inText(text)),
});

export function outcomeOf(api, { assembly, issue, diagnostics, limit }) {
    if (assembly !== null) {
        return { accepted: api.programEntries(assembly.program).map(entry => entry.name) };
    }
    if (issue !== null) {
        return { invalid: { ...issue } };
    }
    if (limit !== null) {
        return { limited: { dimension: limit.dimension, used: limit.used, requested: String(limit.requested) } };
    }
    return {
        refused: diagnostics.map(({ site, related, applications, ...details }) => ({
            ...details,
            ...place(site),
            related: related.map(place),
            applications: applications.map(row => ({ name: row.name, ...place(row.site) })),
        })),
    };
}

// The shared case harness calls the opaque backend input "program".
// Pass the whole assembly to emission so selections share its stamp source.
export function compiler(api, emit) {
    function prepare(project) {
        const result = api.checkSource(build(api, project));
        return { outcome: outcomeOf(api, result), program: result.assembly };
    }
    return {
        prepare,
        check: project => prepare(project).outcome,
        async emit(project, calls, assembly) {
            const [instance, module] = project.roots[0];
            const root = api
                .programModules(assembly.program)
                .findIndex(row => row.instance === instance && row.module === module);
            return await emit(assembly, root, [...new Set(calls.map(row => row.call))]);
        },
        async call(project, calls, assembly) {
            return emit === null ? null : callAll(await this.emit(project, calls, assembly), calls);
        },
    };
}

export const current = compiler(host, null);
