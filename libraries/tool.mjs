// Bootstrap for Node. Return Cargo fields verbatim. The version policy lives in cargo.ts.
import { readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "smol-toml";

export function version() {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
}

export function manifest(folder) {
    try {
        const cargo = parse(readFileSync(join(folder, "Cargo.toml"), "utf8"));
        const dependency = cargo.dependencies?.tsonic_runtime;
        const [name, release] = runtime(folder, dependency);
        const fields = [cargo.package?.edition, cargo.package?.["rust-version"], name, release];
        return ["", ...fields.map(field => field === undefined ? "" : typeof field === "string" ? field : "<inherited or invalid>")];
    } catch (error) {
        return [error.message];
    }
}

export function roots(folder) {
    try {
        const cargo = parse(readFileSync(join(folder, "Cargo.toml"), "utf8"));
        const paths = Array.isArray(cargo.bin) ? cargo.bin.map(bin => bin.path) : [];
        const values = [cargo.package?.name, cargo.lib?.path, cargo.profile?.release?.panic, ...paths];
        return ["", ...values.map(field => typeof field === "string" ? field : "")];
    } catch (error) {
        return [error.message];
    }
}

function runtime(folder, dependency) {
    if (typeof dependency?.path !== "string" || dependency.package !== undefined && dependency.package !== "tsonic_runtime") return [];
    try {
        const path = realpathSync(resolve(folder, dependency.path));
        if (path !== realpathSync(join(folder, "node_modules/@tsonic/rust/runtime"))) return [];
        const crate = parse(readFileSync(join(path, "Cargo.toml"), "utf8"));
        return [crate.package?.name, crate.package?.version];
    } catch {
        return [];
    }
}
