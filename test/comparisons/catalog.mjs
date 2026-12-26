import { comparable } from "../cases/released.mjs";
import { readFileOfCases } from "../cases/read.mjs";
import { cases } from "./cases.mjs";
import { closures } from "./closures.mjs";
import { compilers } from "./compilers.mjs";
import { libraries } from "./libraries.mjs";
import { observed } from "./observations.mjs";
import { recorded } from "./recorded.mjs";
import { samples } from "./samples.mjs";
import { shape } from "./shapes.mjs";
import { variants } from "./variants.mjs";

async function interactions() {
    const projects = new Map();
    for (const file of ["equivalent-forms", "indirect-map", "refill-paths"]) {
        const rows = await readFileOfCases(new URL("./", import.meta.url), "interactions/" + file);
        for (const { name, content } of rows) projects.set(name, () => observed(content));
    }
    return projects;
}

// Every project by its name, `group/name`, with a function that reads it. `backend` is the folder of the present backend.
export async function catalog({ backend, groups: selected = [] }) {
    const groups = [await cases(), closures(), await recorded(backend), samples(), compilers(backend)];
    if (selected.includes("variants") || selected.includes("budgets")) groups.push(await variants(selected));
    if (selected.includes("interactions")) groups.push(await interactions());
    if (selected.includes("libraries")) groups.push(await libraries());
    return new Map(groups.flatMap(group => [...group]));
}

// A choice is the name of a project or the beginning of one up to a `/` or a `:`.
export function chosen(names, choices) {
    const matches = (name, choice) => name === choice || name.startsWith(choice + "/") || name.startsWith(choice + ":");
    for (const choice of choices) if (!names.some(name => matches(name, choice))) throw new Error("No such project: " + choice);
    return choices.length === 0 ? names : names.filter(name => choices.some(choice => matches(name, choice)));
}

// `shapes/<shape>/<size>` is a written program and is in no list.
export async function read(projects, name, compiler = "current") {
    const [group, kind, size] = name.split("/");
    const project = group === "shapes" ? shape(kind, Number(size)) : await projects.get(name)(compiler);
    if (compiler === "released") {
        if (project.released !== undefined) return { name, ...project.released };
        if (!comparable(project)) return null;
    }
    return { name, ...project };
}
