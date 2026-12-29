// Run the ordinary package reader under the evaluator. Collect examples
// into batches so checking the package does not scale with the case count.
import { check } from "./project.mjs";

const verify = `import { readPattern, spelling } from "./patterns/reader";
import { width16 } from "./text/utf16";
type Case = { pattern: string, valid: boolean, place: string | null, reason: string | null, random: boolean };
function verify(cases: Case[]): uint32 {
    let accepted: uint32 = 0;
    for (const item of cases) {
        const codes = spelling(item.pattern);
        const problem = readPattern(codes);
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
                    offset += width16(c.code);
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
        const rows = cases
            .slice(i, i + 4000)
            .map(
                ([text, valid, place = null, reason = null, random = false]) =>
                    `{pattern:${JSON.stringify(text)},valid:${valid},place:${JSON.stringify(place)},reason:${JSON.stringify(reason)},random:${random}}`,
            );
        const source = verify + `export const checked = verify([${rows.join(",\n")}]);`;
        check(new Map([["probe.ts", source]]), ["probe.ts"]);
    }
}
