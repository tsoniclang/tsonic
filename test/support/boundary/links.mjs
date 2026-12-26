import * as api from "@tsonic/rust";
import { readFileSync } from "node:fs";

const native = readFileSync(new URL("./native.rs", import.meta.url), "utf8");
const operations = new Map([
    ["record", "record"], ["notes", "notes"], ["drain", "drain"], ["failClose", "fail_close"],
    ["abs(int32)", "magnitude"], ["abs(boolean)", "truth"], ["apply", "apply"], ["keep", "keep"],
    ["callKept", "call_kept"], ["B.constructor", "make"], ["B.value", "value"],
]);

// The shared cases assign identities to declarations. Link each identity
// once even if the same declaration occurs in several closed bodies.
export function boundary(program, options) {
    const used = new Set();
    for (const site of api.externals(program)) {
        if (!site.id.startsWith("boundary#") || used.has(site.id)) continue;
        const target = operations.get(site.id.slice("boundary#".length));
        if (target === undefined) continue;
        api.linkFunction(options, site.id, "crate::boundary::" + target);
        for (const input of site.inputs) api.linkValue(options, input.callback ? "FnOnce(direct)" : "direct");
        api.linkValue(options, "direct");
        api.linkNeeds(options, site.fails ? "failure" : "none", false);
        used.add(site.id);
    }
    if (api.externalClasses(program).some(row => row.id === "boundary#B")) {
        api.linkClass(options, "boundary#B", "crate::boundary::B");
        api.linkTrait(options, "boundary#B", "core::clone::Clone");
        used.add("boundary#B");
    }
    return used.size === 0 ? null : native;
}
