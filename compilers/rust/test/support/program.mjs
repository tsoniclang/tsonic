import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { shared, sourceProject } from "./adapter.mjs";
import * as api from "@tsonic/rust";
import { application, build, execute } from "./build.mjs";

export function compile(text, path = "main.ts") {
    const source = sourceProject(true);
    api.addModule(source, "project", path, Buffer.from(text));
    api.addRoot(source, "project", path);
    const checked = api.checkSource(source);
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const result = api.emitRust(checked.program, api.createOptions());
    assert.equal(result.diagnostic, null, JSON.stringify(result.diagnostic));
    return application(result.project);
}

// Use the text of the worked example so line and column remain part of the contract.
export function example() {
    return compile(readFileSync(new URL("../programs/entry.ts", import.meta.url), "utf8"), "src/main.ts");
}

export function assertFailure(result) {
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "Error: 14 is more than 10\n    at src/main.ts:19:26\n");
}

const { build: projectFrom } = await shared("current.mjs");
const { limits } = await shared("read.mjs");

export function runProgram(files, inputs) {
    const modules = Object.entries(files).map(([path, text]) => ({
        instance: "app",
        module: path.slice(0, -3),
        path,
        logical: path,
        text,
        bytes: Buffer.from(text),
    }));
    const facts = { fails: false, thread: "any", requires: "nothing", inputs: [{}] };
    modules.find(row => row.path === "console.ts").named = [{ id: "print", name: "print", facts }];
    const source = projectFrom(api, { modules, roots: [["app", "main"]], library: false, maps: [], limits });
    const checked = api.checkSource(source);
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.linkFunction(options, "print", "crate::print_line");
    api.linkValue(options, "&");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = api.emitRust(checked.program, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const folder = application(project);
    appendFileSync(
        join(folder, "out/rust/main.rs"),
        '\nfn print_line(text: &tsonic_runtime::Text) { println!("{}", text.as_str()); }\n',
    );
    const executable = build(folder, process.env.TSONIC_RUST_CASE_RELEASE === "1");
    const child = execute(folder, executable, inputs);
    return { code: child.status, output: child.stdout, errors: child.stderr };
}
