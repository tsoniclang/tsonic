import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { casesOf, exercise } from "./cases.mjs";

// `newModules` counts the modules of the entries that `new` writes, with those of the driver, `libraryModules` those of a library, without a driver. The backend supplies the files of its package, what it prints for the next step, and how to run that step.
export function checkPackages(folder, target) {
    const { command, start } = target;
    const cases = casesOf(scenarios(target));
    for (const [index, row] of cases.entries()) {
        test(row.title, async () => {
            const cwd = join(folder, "actual-" + index);
            await mkdir(cwd, { recursive: true });
            await target.prepare?.(cwd);
            let build;
            await exercise(
                async (at, words) => {
                    if (words[0] === "@run") {
                        return start(at, build);
                    }
                    const result = await command(at, words);
                    if (words[0] === "build") {
                        build = result.output;
                    }
                    return result;
                },
                row,
                cwd,
            );
        });
    }
}

function help(name, handbook) {
    const file = new URL(`../../../docs/handbook/${handbook}/build.md`, import.meta.url);
    const steps = [...readFileSync(file, "utf8").matchAll(/^\x60{3}sh\n([\s\S]*?)\n\x60{3}$/gm)];
    if (steps.length < 2) {
        throw Error("Missing setup commands in " + file);
    }
    const lines = [steps[0][1], steps[1][1]].join("\n").replaceAll("\n", "\n> ");
    return `> Set up the platform project yourself.
> ${lines}
> In tsonic.json use "targets": ["${name}"]
> https://tsonic.org/handbook/${handbook}/build/`;
}

function runningScenarios(name, version, next, setup, newModules) {
    return `== the name of the program
$ --version
> tsonic-${name} ${version}
= 0

== help gives the setup commands from the handbook
$ help
${setup}
= 0
- tsonic.json
- tsconfig.json

== a new program is built and runs
$ new
> Wrote tsonic.json
> Wrote src/main.ts
> Wrote tsconfig.json
${setup}
= 0
+ tsonic.json
{
    "main": "src/main.ts",
    "targets": ["${name}"],
    "autoImport": ["lang:defaults", "common:prelude"],
    "slash": { "module": "common:pattern", "export": "literal" }
}
$ check
> Checked ${newModules + 1} modules
= 0
$ build
> Wrote out/${name}
> ${next}
= 0
$ @run
= 0
$ new
> Left tsconfig.json as it is
${setup}
= 0

== new and build with an output set for this target
-- tsonic.json
{ "main": "src/main.ts", "targets": { "${name}": { "output": "built/{target}" } }, "output": "other" }
-- src/main.ts
export function main(): void {}
$ new
> Wrote tsconfig.json
${setup}
= 0
$ build
> Wrote built/${name}
> ${next.replaceAll("out/", "built/")}
= 0
`;
}

function libraryAndFailureScenarios(name, next, setup, libraryModules) {
    return `
== a new library is checked
$ new --library acme
> Wrote tsonic.json
> Wrote src/index.ts
> Wrote tsconfig.json
${setup}
= 0
$ check
> Checked ${libraryModules + 1} modules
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
}

const scenarios = ({ name, version, handbook, next, newModules, libraryModules }, setup = help(name, handbook)) =>
    runningScenarios(name, version, next, setup, newModules) +
    libraryAndFailureScenarios(name, next, setup, libraryModules);
