import { emitUniform } from "../support/boundary/frame.mjs";
import { collect } from "../programs/applications/packages.mjs";
import { runClient } from "../support/build.mjs";
import assert from "node:assert/strict";
import { sourceProject } from "../support/adapter.mjs";
import * as api from "@tsonic/rust";

export function emit(text, application = false, testBuild = false, imports = [], styleNames = true) {
    const source = sourceProject(application, text, imports);
    const options = api.createOptions();
    collect(source, options);
    const checked = api.checkSource(source);
    assert.ok(checked.assembly, JSON.stringify([checked.issue, checked.limit, checked.diagnostics]));
    options.test = testBuild;
    if (!styleNames) {
        options.styleNames = false;
    }
    if (!application) {
        api.programEntries(checked.assembly.program).forEach((_, index) => api.selectEntry(options, index));
    }
    return emitUniform(checked.assembly, options);
}

export function checkClient(project, body) {
    runClient(
        project,
        `
fn main() {
    #[allow(unused_imports)]
    use tsonic_runtime::Text;
    library::case_driver::finish(async {
        ${body}
        Ok(())
    }).unwrap();
}`,
    );
}

export function emitText(text, application = false, testBuild = false) {
    return emit(text, application, testBuild, ["common:text"]);
}
