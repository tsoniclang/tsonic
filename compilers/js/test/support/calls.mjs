import { mkdtempSync, realpathSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Runs `action` with an environment in which Node counts the calls of every function, also in workers. The answer gives
// the counts for a name in the source: one number for each function of the output that was made from it.
export function counted(cwd, action) {
    const folder = mkdtempSync(join(cwd, "calls-"));
    action({ NODE_V8_COVERAGE: folder });
    const modules = pathToFileURL(join(realpathSync(join(cwd, "out")), "project") + "/").href;
    const functions = readdirSync(folder)
        .flatMap(file => JSON.parse(readFileSync(join(folder, file), "utf8")).result)
        .filter(unit => unit.url.startsWith(modules))
        .flatMap(unit => unit.functions);
    // The outer range counts the calls. A second function with the name has a number behind it.
    return name =>
        functions
            .filter(({ functionName }) => functionName.replace(/_\d+$/, "") === name)
            .map(({ ranges }) => ranges[0].count)
            .sort((a, b) => a - b);
}
