import { cases } from "./cases.mjs";
import { closures } from "./closures.mjs";
import { compilers } from "./compilers.mjs";
import { recorded } from "./recorded.mjs";
import { samples } from "./samples.mjs";
import { shape } from "./shapes.mjs";
import { tsumo } from "./tsumo.mjs";

// Every project by its name, `group/name`, with a function that reads it. `backend` is the folder of the present backend.
export async function catalog({ backend, tsumo: folder }) {
    const groups = [await cases(), closures(), await recorded(backend), await samples(), tsumo(folder), compilers(backend)];
    return new Map(groups.flatMap(group => [...group]));
}

// A choice is the name of a project or the beginning of one up to a `/` or a `:`.
export function chosen(names, choices) {
    const matches = (name, choice) => name === choice || name.startsWith(choice + "/") || name.startsWith(choice + ":");
    for (const choice of choices) if (!names.some(name => matches(name, choice))) throw new Error("No such project: " + choice);
    return choices.length === 0 ? names : names.filter(name => choices.some(choice => matches(name, choice)));
}

// `shapes/<shape>/<size>` is a written program and is in no list.
export async function read(projects, name) {
    const [group, kind, size] = name.split("/");
    const project = group === "shapes" ? shape(kind, Number(size)) : await projects.get(name)();
    return { name, ...project };
}
