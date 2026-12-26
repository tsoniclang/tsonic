import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { casesOf, exercise } from "./cases.mjs";

// The backend supplies the files of its package, what it prints for the next step, and how to run that step.
export function checkPackages(folder, target) {
    const { command, start } = target;
    const cases = casesOf(scenarios(target));
    for (const [index, row] of cases.entries()) test(row.title, async () => {
        const cwd = join(folder, "actual-" + index);
        await mkdir(cwd, { recursive: true });
        await target.prepare?.(cwd);
        let build;
        await exercise(async (at, words) => {
            if (words[0] === "@run") return start(at, build);
            const result = await command(at, words);
            if (words[0] === "build") build = result.output;
            return result;
        }, row, cwd);
    });
}

const scenarios = ({ name, version, handbook, next }) => `== the name of the program
$ --version
> tsonic-${name} ${version}
= 0

== a new program is built and runs
$ new
> Wrote tsonic.json
> Wrote src/main.ts
> Wrote tsconfig.json
> Set up the platform project yourself. See https://tsonic.org/handbook/${handbook}/build/
= 0
+ tsonic.json
{
    "main": "src/main.ts",
    "targets": ["${name}"]
}
$ check
> Checked 1 modules
= 0
$ build
> Wrote out/${name}
> ${next}
= 0
$ @run
= 0
$ new
> Left tsconfig.json as it is
> Set up the platform project yourself. See https://tsonic.org/handbook/${handbook}/build/
= 0

== new and build with an output set for this target
-- tsonic.json
{ "main": "src/main.ts", "targets": { "${name}": { "output": "built/{target}" } }, "output": "other" }
-- src/main.ts
export function main(): void {}
$ new
> Wrote tsconfig.json
> Set up the platform project yourself. See https://tsonic.org/handbook/${handbook}/build/
= 0
$ build
> Wrote built/${name}
> ${next.replaceAll("out/", "built/")}
= 0

== a new library is checked
$ new --library acme
> Wrote tsonic.json
> Wrote src/index.ts
> Wrote tsconfig.json
> Set up the platform project yourself. See https://tsonic.org/handbook/${handbook}/build/
= 0
$ check
> Checked 1 modules
= 0
$ build
! This package is a library. It is installed with its sources, so there is nothing to build. Use check.
= 2

== an error that nobody handles ends the program
-- tsonic.json
{ "main": "src/main.ts", "targets": ["${name}"] }
-- src/main.ts
export function main(): void { throw new Error("no"); }
$ build
> Wrote out/${name}
> ${next}
= 0
$ @run
...
= 1
`;
