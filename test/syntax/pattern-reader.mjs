// Run the ordinary package reader under the evaluator. Collect examples
// into batches so checking the package does not scale with the case count.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import * as api from "@tsonic/host";

function sources() {
    const modules = new Map();
    function read(path) {
        if (modules.has(path)) return;
        const text = readFileSync(new URL("../../../libs/common/src/" + path, import.meta.url), "utf8");
        modules.set(path, text);
        for (const [, specifier] of text.matchAll(/from\s+"(\.[^"]+)"/gu)) {
            read(posix.join(posix.dirname(path), specifier + ".ts"));
        }
    }
    read("patterns/reader.ts");
    return modules;
}

const modules = sources();
const verify = `import { readPattern } from "./patterns/reader";
type Case = { pattern: string, valid: boolean, place: string | null, reason: string | null, random: boolean };
function verify(cases: Case[]): uint32 {
    let accepted: uint32 = 0;
    for (const item of cases) {
        const problem = readPattern(item.pattern);
        if (problem === null) {
            if (!item.valid) throw new Error("accepted " + item.pattern);
            accepted += 1;
        } else {
            if (item.random && problem.reason === "Another group has this name") continue;
            if (item.valid) throw new Error("refused " + item.pattern);
            if (item.reason !== null && problem.reason !== item.reason) throw new Error("reason " + item.pattern);
            if (item.place !== null) {
                let offset: uint32 = 0;
                let text = "";
                for (const c of item.pattern) {
                    if (problem.start <= offset && offset < problem.end) text += \`\${c}\`;
                    offset += c.code > 65535 ? 2 : 1;
                }
                if (item.place !== text) throw new Error("place " + item.pattern);
            }
        }
    }
    return accepted;
}
`;

export function checkPatterns(cases) {
    for (let i = 0; i < cases.length; i += 4000) {
        const project = api.createProject(false);
        api.limitSource(project, 128, 67108864, 4000000, 32);
        api.limitAnalysis(project, 512, 500000000, 100000);
        api.limitEvaluation(project, 500000000, 256, 536870912);
        for (const [file, text] of modules) api.addModule(project, "grammar", file, Buffer.from(text));
        const rows = cases.slice(i, i + 4000).map(([text, valid, place = null, reason = null, random = false]) =>
            `{pattern:${JSON.stringify(text)},valid:${valid},place:${JSON.stringify(place)},reason:${JSON.stringify(reason)},random:${random}}`);
        const source = verify + `export const checked = verify([${rows.join(",\n")}]);`;
        api.addModule(project, "grammar", "probe.ts", Buffer.from(source));
        api.addRoot(project, "grammar", "probe.ts");
        const { program, issue, limit, diagnostics } = api.checkSource(project);
        assert.ok(program, JSON.stringify([issue, limit, diagnostics.slice(0, 3)]));
    }
}
