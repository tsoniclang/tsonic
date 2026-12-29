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

const facts = new Set([
    "layout/class.ts",
    "layout/release.ts",
    "selection/frames.ts",
    "selection/links.ts",
    "emit/adapters/local.ts",
    "emit/adapters/runtime.ts",
]);

// The rules of design/lld/01-output.md, sections 1 and 2.
export const rules: Rules = {
    folders: ["tree", "runtime", "printer", "layout", "selection", "emit", "project"],
    outside(source, target) {
        if (facts.has(source) && target === "@source/facts") {
            return true;
        }
        const printing = /^(tree|runtime|printer)\//.test(source);
        return (printing ? general : general.concat(program)).some(start => target.startsWith(start));
    },
    levels: [],
    choices: new Map([
        ["BinaryOperator", "tree/operator.ts"],
        ["UnaryOperator", "tree/operator.ts"],
        ["Intrinsic", "tree/intrinsic.ts"],
        ["NumberName", "tree/intrinsic.ts"],
        ["Convention", "tree/type.ts"],
        ["Jump", "tree/statement.ts"],
    ]),
};

export interface Listing {
    readonly written: string[];
    readonly planned: string[];
    readonly open: string[];
    readonly fixtures: string[];
}

// The files of the list in section 1. A folder without files there is open: it can contain any.
export function listing(design: string): Listing {
    const text = design.slice(design.indexOf("    src/\n")).split("\n\n")[0] ?? "";
    const fixtures: string[] = [];
    const written: string[] = [],
        planned: string[] = [],
        folders: string[] = [],
        path: string[] = [];
    for (const line of text.split("\n")) {
        const [, space = "", name = ""] = line.match(/^( +)(\S+)/) ?? [];
        path.length = (space.length - 4) / 2;
        const full = [...path, name].join("");
        if (line.endsWith("(fixtures)")) {
            fixtures.push(full);
        }
        if (name.endsWith("/")) {
            path.push(name);
            folders.push(full);
        } else {
            (line.endsWith("(not written yet)") ? planned : written).push(full);
        }
    }
    const all = [...written, ...planned];
    return { written, planned, fixtures, open: folders.filter(folder => !all.some(file => file.startsWith(folder))) };
}
