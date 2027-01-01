import { quoted } from "@command/output/json";
import { installedAt } from "@command/package/npm";
import { cleaned, forward } from "@command/settings/paths";
import { commandLine, pathArgument } from "@command/output/line";
import { realpathSync } from "node:fs";
import { join as joinPath, relative } from "node:path";
import { cwd } from "node:process";
import { Json, jsonOf } from "../reader/json";
import { roots, cargoGraph } from "../reader/tool";

// Cargo resolves the target path from the directory of the manifest.
export function projectIssue(folder: string, output: string, start: boolean): string | null {
    const fields = roots(folder);
    if (!fields[0].isEmpty()) {
        return "Cannot inspect Cargo.toml. " + fields[0];
    }
    const file = start ? "main.rs" : "lib.rs";
    const path = cleaned(relative(folder, output) + "/" + file);
    const line = "path = " + quoted(path).split("\u007f").join("\\u007f");
    if (start) {
        if (fields[1].isEmpty()) {
            return 'Set name = "app" in [package] of Cargo.toml.';
        }
        let found = false;
        for (let i: uint32 = 3; i < fields.len(); i += 1) {
            if (cleaned(fields[i]) === path) {
                found = true;
            }
        }
        if (!found) {
            return "In Cargo.toml use\n[[bin]]\nname = " + quoted(fields[1]) + "\n" + line;
        }
    } else if (cleaned(fields[2]) !== path) {
        return "In Cargo.toml use\n[lib]\n" + line;
    }
    return null;
}

export const handbook = "https://tsonic.org/handbook/rust/build/";

// npm can install a package in any parent folder. Without the package its installation is the first step.
export function addition(name: string, crate: string, folder: string): string {
    const path = installedAt(name, folder);
    if (path === null) {
        return commandLine(["npm", "install", name]);
    }
    const at = pathArgument(forward(relative(folder, joinPath(path, crate))));
    return commandLine(["cargo", "add", "--path", at]);
}

export function setup(): string {
    const folder = cwd();
    return `Use Rust 1.98.1 or newer. In a new folder run cargo init --bin --name app
for an application or cargo init --lib for a library.
npm init -y
npm install --save-dev tsonic @tsonic/rust
npm install @tsonic/common
Use only trusted dependencies. Even during check, Rustdoc can run their
build scripts and procedural macros with your permissions.
Move the unused src/main.rs outside src. Keep edition = "2024" in [package].
Add to Cargo.toml (adjust the output path if configured):
[[bin]]
name = "app"
path = "out/rust/main.rs"

For library output use [lib] with path = "out/rust/lib.rs" instead of [[bin]].
${addition("@tsonic/rust", "runtime", folder)}
${addition("@tsonic/platform-rust", "", folder)}
cargo add libc@0.2
Add each native library as a direct path dependency before fetching.
cargo fetch
npx tsonic build
cargo build --release
For an application run cargo run --release.`;
}

// Resolve an import in the package that declared it, then choose the spelling visible to main.rs.
export class CargoImport {
    folder: string;
    producer: string;
    module: string;
    error: string;
    missing: string;

    constructor(folder: owned<string>, module: owned<string>) {
        this.folder = folder;
        this.producer = folder;
        this.module = module;
        this.error = "";
        this.missing = "";
    }
}

function packageId(j: Json, folder: string): string {
    const file = realpathSync(folder) + "/Cargo.toml";
    for (const row of j.children(j.get(j.root, "packages"))) {
        if (realpathSync(j.field(row, "manifest_path")) === file) {
            return j.field(row, "id");
        }
    }
    return "";
}

function packageRow(j: Json, id: string): uint32 {
    for (const row of j.children(j.get(j.root, "packages"))) {
        if (j.field(row, "id") === id) {
            return row;
        }
    }
    return 0;
}

function edges(j: Json, id: string): uint32[] {
    let result: uint32[] = [];
    for (const node of j.children(j.get(j.get(j.root, "resolve"), "nodes"))) {
        if (j.field(node, "id") !== id) {
            continue;
        }
        for (const edge of j.children(j.get(node, "deps"))) {
            for (const kind of j.children(j.get(edge, "dep_kinds"))) {
                if (j.kind(j.get(kind, "kind")) === "null") {
                    result.push(edge);
                    break;
                }
            }
        }
    }
    return move(result);
}

function dependencyRow(j: Json, producer: string, edge: uint32): uint32 {
    const name = j.field(packageRow(j, j.field(edge, "pkg")), "name");
    for (const dep of j.children(j.get(packageRow(j, producer), "dependencies"))) {
        if (j.field(dep, "name") !== name || j.kind(j.get(dep, "kind")) !== "null") {
            continue;
        }
        const rename = j.field(dep, "rename");
        if (!rename.isEmpty() && rename.replaceAll("-", "_") !== j.field(edge, "name")) {
            continue;
        }
        for (const kind of j.children(j.get(edge, "dep_kinds"))) {
            if (j.kind(j.get(kind, "kind")) === "null" && j.field(kind, "target") === j.field(dep, "target")) {
                return dep;
            }
        }
    }
    return 0;
}

function addCommand(j: Json, dep: uint32, project: string, requested: string): string {
    const name = j.field(dep, "name");
    const path = j.field(dep, "path");
    const source = j.field(dep, "source");
    let words: string[] = ["cargo", "add"];
    if (!path.isEmpty()) {
        words.push("--path");
        words.push(pathArgument(relative(project, path)));
    } else if (source.startsWith("git+")) {
        const parts = source.split("git+")[1].split("?");
        words.push("--git");
        words.push(parts[0]);
        if (parts.len() === 2) {
            const pair = parts[1].split("=");
            if (pair.len() === 2 && (pair[0] === "branch" || pair[0] === "tag" || pair[0] === "rev")) {
                words.push("--" + pair[0]);
                words.push(pair[1]);
            }
        }
        words.push(name);
    } else {
        const requirement = j.field(dep, "req");
        const caret = requirement.after(requirement.start(), "^");
        const version = caret === null ? requirement : requirement.slice(caret);
        words.push(version === "*" ? name : name + "@" + version);
    }
    const rename = j.field(dep, "rename");
    if (!rename.isEmpty() || requested !== name.replaceAll("-", "_")) {
        words.push("--rename");
        words.push(rename.isEmpty() ? requested : rename);
    }
    return commandLine(words);
}

function resolvedImport(app: Json, producer: Json, project: string, result: mut<CargoImport>): void {
    const owner = packageId(producer, result.producer);
    let parts = result.module.split("::");
    const alias = parts[0].replaceAll("-", "_");
    let source: uint32 = 0;
    for (const edge of edges(producer, owner)) {
        if (producer.field(edge, "name") === alias) {
            if (source !== 0) {
                result.error = "Ambiguous Cargo dependency " + alias;
                return;
            }
            source = edge;
        }
    }
    if (source === 0) {
        result.error = "Expected one active direct dependency named " + alias + " in " + result.producer;
        return;
    }
    const id = producer.field(source, "pkg");
    for (const edge of edges(app, packageId(app, project))) {
        if (app.field(edge, "pkg") === id) {
            parts[0] = app.field(edge, "name");
            result.module = parts.join("::");
            result.folder = project;
            result.producer = project;
            return;
        }
    }
    const dep = dependencyRow(producer, owner, source);
    if (dep === 0) {
        result.error = "No Cargo requirement for " + alias + " in " + result.producer;
        return;
    }
    result.missing =
        "Generated Rust needs a direct dependency on " + alias + ". Run " + addCommand(producer, dep, project, alias);
}

export class CargoEdges {
    private readonly project: string;
    private graph: Json | null;

    constructor(project: owned<string>) {
        this.project = project;
        this.graph = null;
    }

    resolve(this: mut<CargoEdges>, folder: string, module: string): CargoImport {
        let result = new CargoImport(folder, module);
        if (this.graph === null) {
            const rows = cargoGraph(this.project);
            if (!rows[0].isEmpty()) {
                result.error = rows[0] + "\nCheck Cargo.toml and run cargo fetch for missing locked dependencies.";
                return move(result);
            }
            this.graph = jsonOf(rows, 1, false);
        }
        const app: borrow<Json | null> = this.graph;
        if (app === null) {
            throw new Error("Missing Cargo graph");
        }
        if (!packageId(app, folder).isEmpty()) {
            result.folder = this.project;
            resolvedImport(app, app, this.project, result);
        } else {
            // A source package can have a Cargo project for imports and no crate of its own in the application.
            const rows = cargoGraph(folder);
            if (!rows[0].isEmpty()) {
                result.error = rows[0];
                return move(result);
            }
            const producer = jsonOf(rows, 1, false);
            resolvedImport(app, producer, this.project, result);
        }
        return move(result);
    }
}
