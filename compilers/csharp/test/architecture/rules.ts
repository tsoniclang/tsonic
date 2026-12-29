import type { Rules } from "../../node_modules/@tsonic/host/test/architecture/rules.ts";

// What the rows of a `Program` refer to.
const program = [
    "@program/",
    "@core/",
    "@types/",
    "@names/declarations/standard",
    "@source/project",
    "@source/external",
    "@syntax/tokens/operators",
];
const general = ["@base/", "@platform/", "platform/format.ts"];

// The rules of design/lld/01-output.md, sections 1 and 2.
export const rules: Rules = {
    folders: ["tree", "runtime", "printer", "layout", "selection", "emit", "project"],
    outside(source, target) {
        if (source.startsWith("printer/")) {
            if (target === "platform/format.ts") {
                return true;
            }
            if (!/^(printer|tree)\//.test(target)) {
                throw new Error(source + " imports " + target);
            }
            return false;
        }
        const local = /^(tree|runtime)\//.test(source);
        if (!local && (target === "@source/facts" || target === "lang:storage")) {
            return true;
        }
        return (local ? general : general.concat(program)).some(start => target.startsWith(start));
    },
    levels: [],
    choices: new Map([["Jump", "tree/statement.ts"]]),
};

export interface Listing {
    readonly written: string[];
    readonly planned: string[];
    readonly open: string[];
}

// The files of the list in section 1. A folder without files there is open: it can contain any.
export function listing(design: string): Listing {
    const text = design.slice(design.indexOf("    src/\n")).split("\n\n")[0] ?? "";
    const written: string[] = [],
        planned: string[] = [],
        folders: string[] = [],
        path: string[] = [];
    for (const line of text.split("\n")) {
        const [, space = "", name = ""] = line.match(/^( +)(\S+)/) ?? [];
        path.length = (space.length - 4) / 2;
        const full = [...path, name].join("");
        if (name.endsWith("/")) {
            path.push(name);
            folders.push(full);
        } else {
            (line.endsWith("(not written yet)") ? planned : written).push(full);
        }
    }
    const all = [...written, ...planned];
    return { written, planned, open: folders.filter(folder => !all.some(file => file.startsWith(folder))) };
}
