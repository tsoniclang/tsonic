import * as api from "@tsonic/rust";
import { sourceProject } from "../../support/adapter.mjs";
import { linkFrame } from "../../support/boundary/frame.mjs";
import { collect } from "../applications/packages.mjs";
import { reading } from "./sources.mjs";

export function compileReading(number, variant) {
    const { source, entry, name } = reading(number, variant);
    const input = sourceProject(false, source);
    const options = api.createOptions();
    collect(input, options);
    const check = api.checkSource(input);
    const { assembly } = check;
    if (!assembly) {
        throw new Error(JSON.stringify([check.issue, check.limit, check.diagnostics]));
    }
    api.selectNamedEntry(options, 0, entry);
    linkFrame(assembly.program, options, true);
    for (const site of api.externals(assembly.program)) {
        if (site.instance === "app" && site.name === "later") {
            const target = variant === "turn" ? "crate::case_driver::later" : "crate::paused::later";
            api.linkFunction(options, site.id, target);
            api.linkValue(options, "direct");
            api.linkNeeds(options, "none", "failure", null, "safe");
            continue;
        }
        if (site.instance !== "app" || site.name !== "started") {
            continue;
        }
        api.linkFunction(options, site.id, "crate::provider::started");
        api.linkValue(options, "direct");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
    }
    const { project, diagnostic } = api.emitRust(assembly, options);
    if (diagnostic) {
        throw new Error(JSON.stringify(diagnostic));
    }
    return { number, name, project, variant };
}
