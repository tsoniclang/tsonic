import { readFileSync } from "node:fs";
import { lent, quiet } from "./foreign.mjs";
import { compile, sandbox, write } from "./project.mjs";

export function fixture(file) {
    return readFileSync(new URL("../programs/examples/recorder/" + file, import.meta.url), "utf8");
}

export function sources() {
    return Object.fromEntries(["main.ts", "events.ts", "fixtures.ts", "samples.ts"].map(name => [name, fixture(name)]));
}

const rules = { observe: { ...quiet, fails: true, inputs: [lent, lent, lent, lent] }, closed: quiet };

// `missing` leaves out the native file.
export function application(files = sources(), { worker = false, missing = false, ...rest } = {}) {
    const cwd = sandbox({ ...files, "events.rules.json": JSON.stringify(rules) });
    if (!missing) write(cwd, "events.mjs", fixture("events.mjs"));
    return compile(files, { cwd, worker, ...rest });
}
