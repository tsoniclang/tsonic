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

// The rules of design/hld/01-output.md, sections 1 and 2.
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

// The hand-maintained inventory in part 1 covers files outside the paired compiler sources.
export function listing(design: string): string[] {
    const start = design.indexOf("\n    runtime/\n");
    if (start === -1) {
        throw new Error("Missing C# inventory in part 1");
    }
    const text = design.slice(start + 1).split("\n\n")[0] ?? "";
    const files: string[] = [];
    const path: string[] = [];
    for (const line of text.split("\n")) {
        const match = /^(    (?:  )*)(\S+)$/.exec(line);
        if (!match || (match[1].length - 4) / 2 > path.length) {
            throw new Error("Invalid inventory line " + line);
        }
        path.length = (match[1].length - 4) / 2;
        const name = match[2];
        if (name.endsWith("/")) {
            path.push(name);
        } else {
            files.push(path.join("") + name);
        }
    }
    return files;
}
