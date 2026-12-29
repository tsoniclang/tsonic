// The shared cases without Mojo, for work on the backend. Build `dist` first.
//   node test/support/cases.mjs                 how many cases have an output or no entry, and why others failed
//   node test/support/cases.mjs lists/parts     the output of the cases whose names begin so, or why there is none
import { emittedCases } from "./emission.mjs";

const [start] = process.argv.slice(2),
    waiting = new Map();
let emitted = 0,
    empty = 0;
for await (const { name, projects, failed } of emittedCases(start)) {
    if (failed !== undefined) {
        waiting.set(failed, [...(waiting.get(failed) ?? []), name]);
    } else if (projects.length === 0) {
        empty += 1;
    } else {
        emitted += 1;
    }
    if (start !== undefined) {
        console.log(
            `# ${name}\n` +
                (failed ??
                    projects.flatMap(({ files }) => files.map(({ path, text }) => `# ${path}\n${text}`)).join("\n")),
        );
    }
}
if (start === undefined) {
    console.log(`${emitted} cases have an output, and ${empty} have no entry`);
    for (const [reason, names] of [...waiting].sort((a, b) => b[1].length - a[1].length)) {
        console.log(String(names.length).padStart(5), reason, "|", names.slice(0, 2).join(", "));
    }
}
