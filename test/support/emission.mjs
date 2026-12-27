// The outputs of shared cases without Mojo.
import { readdir } from "node:fs/promises";
import * as api from "@tsonic/mojo";
import { linkTurn, turn } from "./adapter.mjs";
import { linkBoundary, boundaryFiles } from "./boundary.mjs";
import { targetFiles } from "./target.mjs";
import { entryGroups } from "./entries.mjs";

const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ build, outcomeOf }, { projectOf, readCases, readFileOfCases }] = await Promise.all(["current.mjs", "read.mjs"].map(load));

// Cases whose answers require Mojo's immediate cleanup of a waiting task or sequence.
export async function localCases() {
    const folder = new URL("../cases/", import.meta.url);
    const files = (await readdir(folder, { recursive: true })).filter(path => path.endsWith(".json")).sort();
    return (await Promise.all(files.map(path => readFileOfCases(folder, path.slice(0, -5).replaceAll("\\", "/"))))).flat();
}

// Links with invented names for the functions and classes without a body.
function linkAll(options, program) {
    const used = linkBoundary(program, options), linked = new Set(used);
    for (const { id, fails, declaringClass, constructs, name, inputs } of api.externals(program)) {
        if (linked.has(id)) continue;
        linked.add(id);
        if (id === turn) { linkTurn(options); continue; }
        api.linkFunction(options, id, "native", declaringClass ?? "", constructs ? "__init__" : name);
        api.linkNeeds(options, fails, false, "");
        for (const [index, input] of inputs.entries()) {
            if (input.type === "DeviceCallback") api.linkCallback(options, index, "native", "DeviceCallback");
        }
    }
    for (const { id, name } of api.externalClasses(program)) if (!used.has(id)) api.linkClass(options, id, "native", name);
    return used;
}

function emitted(program, positions) {
    const options = api.createOptions();
    for (const position of positions) api.selectEntry(options, position);
    const used = linkAll(options, program);
    const { project, diagnostic } = api.emitMojo(program, options);
    if (diagnostic !== null) return { diagnostic };
    return { project: { ...project, files: boundaryFiles(project.files, used) }, diagnostic };
}

export function signatureOutcome(source) {
    return outcomeOf(api, api.checkSource(build(api, projectOf({ source, library: true }))));
}

// The projects of an accepted case. A target refuses two functions with one name in one output, so the second one has an output of
// its own.
export function projectsOf(content) {
    const result = api.checkSource(build(api, targetFiles(projectOf(content)))), { program } = result;
    if (program === null) throw new Error("The case is refused: " + JSON.stringify(outcomeOf(api, result).refused.map(row => [row.code, row.reason])));
    // An application has its main. A library with no entries must refuse an empty selection.
    const rounds = content.library ? entryGroups(api.programEntries(program), content.accepted) : [[]];
    if (rounds.length === 0 && emitted(program, []).diagnostic?.code !== "MOJO_EXPORT") {
        throw new Error("A library without an entry is not refused");
    }
    const projects = rounds.map(positions => {
        const { project, diagnostic } = emitted(program, positions);
        if (diagnostic !== null) throw new Error(diagnostic.code + " " + diagnostic.message);
        return project;
    });
    const outside = [...api.externals(program), ...api.externalClasses(program)];
    return { projects, linked: outside.some(({ id }) => id !== turn && !id.startsWith("boundary#")) };
}

// Every accepted case whose name begins so: { name, projects, called, linked } or { name, failed }. There are no projects for a library
// without an entry. `called` says whether the case has calls, and `linked` whether it needs a native file.
export async function* emittedCases(start = "") {
    for (const { name, content } of [...await readCases(), ...await localCases()]) {
        if (content.accepted === undefined || !name.startsWith(start)) continue;
        try {
            const { projects, linked } = projectsOf({ ...content, name });
            yield { name, projects, linked, called: content.calls !== undefined };
        } catch (error) {
            yield { name, failed: error.stack.split("\n").slice(0, 4).map(line => line.trim()).join(" < ") };
        }
    }
}
