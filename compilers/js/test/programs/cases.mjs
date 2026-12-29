import { readFile, readdir } from "node:fs/promises";

const corpus = new URL("./corpus/", import.meta.url);
const file = name => new URL(name + ".json", corpus);

// Names relative to the corpus, in the order of the alphabet.
export async function caseNames() {
    return (await readdir(corpus, { recursive: true }))
        .filter(path => path.endsWith(".json"))
        .map(path => path.replaceAll("\\", "/").slice(0, -5))
        .sort();
}

export async function readCase(name) {
    return JSON.parse(await readFile(file(name), "utf8"));
}

// A name selects a case or a whole group.
export function selected(names, choices) {
    if (choices.length === 0) {
        return names;
    }
    for (const choice of choices) {
        if (!names.some(name => name === choice || name.startsWith(choice + "/"))) {
            throw new Error("No such case: " + choice);
        }
    }
    return names.filter(name => choices.some(choice => name === choice || name.startsWith(choice + "/")));
}
