// The interface of the compiler in this repository.
import * as api from "@tsonic/host";

function addContract(project, { instance, module, revision, text, operations }) {
    api.addContract(project, instance, module, revision, text);
    for (const row of operations) {
        api.addOperation(project, row.start, row.mayFail ?? false, row.independent ?? false, row.reentrant ?? false);
        for (const { normal = "None", failure = "None", retained = false, callback = "Never", condition, obligation = null } of row.parameters) {
            api.addParameter(project, normal, failure, retained, callback);
            if (condition !== undefined || obligation !== null) api.requireCondition(project, condition ?? "None", obligation);
        }
        if (row.obligation !== undefined) api.requireObligation(project, row.obligation);
    }
}

function build({ modules, roots, library, maps, prelude, limits }) {
    const project = api.createProject(!library, prelude);
    api.limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    api.limitAnalysis(project, limits.depth, limits.work, limits.instances);
    api.limitEvaluation(project, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    for (const row of modules) {
        api.addModule(project, row.instance, row.module, row.bytes);
        api.nameModule(project, row.logical, row.path);
        if (row.contract !== null) addContract(project, row.contract);
    }
    for (const [instance, module] of roots) api.addRoot(project, instance, module);
    for (const [owner, specifier, [instance, module]] of maps) api.mapModule(project, owner, specifier, instance, module);
    return project;
}

const place = ({ instance, module, start, end }) => ({ module: [instance, module], start, end });

export const current = {
    check(project) {
        const { program, issue, diagnostics, limit } = api.checkSource(build(project));
        if (program !== null) return { accepted: api.programEntries(program).map(entry => entry.name) };
        if (issue !== null) return { invalid: { ...issue } };
        if (limit !== null) return { limited: { dimension: limit.dimension, used: limit.used, requested: String(limit.requested) } };
        return { refused: diagnostics.map(({ code, site, related, expected, actual, spelling, production }) =>
            ({ code, ...place(site), related: related.map(place), expected, actual, spelling, production })) };
    },
    // No backend yet.
    async call() { return null; },
};
