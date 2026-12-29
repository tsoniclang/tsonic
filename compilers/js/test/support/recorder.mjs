import { readFileSync } from "node:fs";
import { compile, sandbox, write } from "./project.mjs";

export function fixture(file) {
    return readFileSync(new URL("../programs/examples/recorder/" + file, import.meta.url), "utf8");
}

export function sources() {
    return Object.fromEntries(["main.ts", "events.ts", "fixtures.ts", "samples.ts"].map(name => [name, fixture(name)]));
}

export function application(files = sources(), { worker = false, ...rest } = {}) {
    const cwd = sandbox(files);
    write(cwd, "events.mjs", fixture("events.mjs"));
    return compile(files, { cwd, worker, ...rest });
}
