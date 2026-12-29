import { runClient } from "../support/build.mjs";
import assert from "node:assert/strict";
import { sourceProject } from "../support/adapter.mjs";
import * as api from "@tsonic/rust";

export function emit(text, application = false, testBuild = false) {
    const source = sourceProject(application);
    api.addModule(source, "project", "main.ts", Buffer.from(text));
    api.addRoot(source, "project", "main.ts");
    const checked = api.checkSource(source);
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    options.test = testBuild;
    if (!application) {
        api.programEntries(checked.program).forEach((_, index) => api.selectEntry(options, index));
    }
    return api.emitRust(checked.program, options);
}

export function checkClient(project, body) {
    runClient(
        project,
        `
fn main() {
    #[allow(unused_imports)]
    use tsonic_runtime::Text;
    tsonic_runtime::start::finish(async {
        ${body}
        Ok(())
    }).unwrap();
}`,
    );
}
