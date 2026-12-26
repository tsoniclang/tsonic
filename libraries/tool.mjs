// Bootstrap for Node. Return Cargo fields verbatim. The version policy lives in cargo.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "smol-toml";

export function version() {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
}

export function manifest(folder) {
    try {
        const cargo = parse(readFileSync(join(folder, "Cargo.toml"), "utf8"));
        const dependency = cargo.dependencies?.tsonic_runtime;
        const requirement = typeof dependency === "string" ? dependency : dependency?.version;
        const fields = [cargo.package?.edition, cargo.package?.["rust-version"], requirement, dependency?.package];
        return ["", ...fields.map(field => field === undefined ? "" : typeof field === "string" ? field : "<inherited or invalid>")];
    } catch (error) {
        return [error.message];
    }
}
