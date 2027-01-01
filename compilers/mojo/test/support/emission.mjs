// The outputs of shared cases without Mojo.
import { readdir } from "node:fs/promises";
import * as api from "@tsonic/mojo";
import { caseApi, driverSite, linkDriver } from "./adapter.mjs";
import { linkBoundary, boundaryFiles } from "./boundary.mjs";
import { runtimeSite, targetFiles } from "./target.mjs";
import { entryGroups } from "./entries.mjs";

const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const [{ build, outcomeOf }, { projectOf, readCases, readFileOfCases }] = await Promise.all(
    ["current.mjs", "read.mjs"].map(load),
);

// Cases whose answers require Mojo's immediate cleanup of a waiting task or sequence.
export async function localCases() {
    const folder = new URL("../programs/cases/", import.meta.url);
    const files = (await readdir(folder, { recursive: true })).filter(path => path.endsWith(".json")).sort();
    return (await Promise.all(files.map(path => readFileOfCases(folder, path.slice(0, -5).replaceAll("\\", "/")))))
        .flat()
        .map(({ name, content }) => ({ name, content: { ambient: { app: ["lang:all"] }, ...content } }));
}

// Links with invented names for the functions and classes without a body.
function linkAll(options, program) {
    const linked = linkDriver(program, options);
    const used = linkBoundary(program, options, linked);
    for (const site of api.externals(program)) {
        const { id, fails, declaringClass, constructs, name, inputs } = site;
        if (linked.has(id) || runtimeSite(site)) {
            continue;
        }
        linked.add(id);
        api.linkFunction(options, id, "native", declaringClass ?? "", constructs ? "__init__" : name);
        api.linkNeeds(options, fails);
        for (const [index, input] of inputs.entries()) {
            if (input.type === "DeviceCallback") {
                api.linkCallback(options, index, "native", "DeviceCallback");
            }
        }
    }
    for (const { id, name } of api.externalClasses(program)) {
        if (!linked.has(id)) {
            api.linkClass(options, id, "native", name);
        }
    }
    return used;
}

function emitted(assembly, positions, styleNames) {
    const options = api.createOptions();
    if (styleNames !== undefined) {
        options.styleNames = styleNames;
    }
    for (const position of positions) {
        api.selectEntry(options, position);
    }
    const used = linkAll(options, assembly.program);
    const { project, diagnostic } = api.emitMojo(assembly, options);
    if (diagnostic !== null) {
        return { diagnostic };
    }
    for (const file of project.files) {
        if (/\bunsafe_mut_cast\b/.test(file.text)) {
            throw new Error("A generated file changes the mutability of an origin");
        }
    }
    return { project: { ...project, files: boundaryFiles(project.files, used) }, diagnostic };
}

export function signatureOutcome(source) {
    return outcomeOf(
        api,
        api.checkSource(build(caseApi, projectOf({ source, library: true, ambient: { app: ["lang:all"] } }))),
    );
}

// The projects of an accepted case. A target refuses two functions with one name in one output, so the second one has an output of
// its own.
export function projectsOf(content) {
    const instances = content.modules?.map(row => row.instance) ?? ["app"];
    const ambient = Object.fromEntries(instances.map(instance => [instance, ["lang:all"]]));
    const source = targetFiles(projectOf({ ambient, ...content }));
    const result = api.checkSource(build(caseApi, source)),
        { assembly } = result;
    if (assembly === null) {
        const outcome = outcomeOf(api, result);
        const details = outcome.refused?.map(row => [row.code, row.reason]) ?? outcome;
        throw new Error("The case is refused: " + JSON.stringify(details));
    }
    // An application has its main. A library with no entries must refuse an empty selection.
    const { program } = assembly;
    const entries = api.programEntries(program);
    const rounds = content.library ? entryGroups(entries, content.accepted) : [[]];
    if (rounds.length === 0 && emitted(assembly, []).diagnostic?.code !== "MOJO_EXPORT") {
        throw new Error("A library without an entry is not refused");
    }
    const projects = rounds.map(positions => {
        const { project, diagnostic } = emitted(assembly, positions, content.styleNames);
        if (diagnostic !== null) {
            throw new Error(diagnostic.code + " " + diagnostic.message);
        }
        return project;
    });
    const outside = [...api.externals(program), ...api.externalClasses(program)];
    // The call adapter selects names on the first root only. The same name on another root is a different entry.
    const [instance, module] = source.roots[0];
    const root = api.programModules(program).findIndex(row => row.instance === instance && row.module === module);
    const calls = new Set(content.calls?.map(row => row.call));
    const missing = entry => entry.root !== root || !calls.has(entry.name);
    const hold = projects.filter((_, i) => !content.calls || rounds[i].some(position => missing(entries[position])));
    return {
        projects,
        hold,
        linked: outside.some(
            site =>
                !driverSite(site) &&
                !site.id.startsWith("boundary#") &&
                !(site.instance === "app" && site.source === "boundary"),
        ),
    };
}

// Hold every export of an uncovered selection. Stand-in links allow emission only.
export async function* emittedCases(start = "", choose = rows => rows) {
    for (const { name, content } of choose([...(await readCases()), ...(await localCases())])) {
        if (content.accepted === undefined || !name.startsWith(start)) {
            continue;
        }
        try {
            const { projects, hold, linked } = projectsOf({ ...content, name });
            yield { name, projects, hold, linked, called: content.calls !== undefined };
        } catch (error) {
            yield {
                name,
                failed: error.stack
                    .split("\n")
                    .slice(0, 4)
                    .map(line => line.trim())
                    .join(" < "),
            };
        }
    }
}
