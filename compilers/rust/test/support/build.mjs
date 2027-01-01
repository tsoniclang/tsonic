import { frameModule } from "./boundary/frame.mjs";
import { stagePlatform } from "../programs/applications/packages.mjs";
import { temporaryDirectory } from "./temporary.mjs";
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const heap = `#[path = ${JSON.stringify(fileURLToPath(new URL("./heap.rs", import.meta.url)))}] pub mod heap;
use std::sync::atomic::Ordering::Relaxed;`;

export const runtime =
    process.env.TSONIC_RUST_TEST_RUNTIME ?? fileURLToPath(new URL("../../dist/runtime", import.meta.url));

// This manifest belongs to the test client. The backend emits only source.
export function application(project) {
    assert.equal(project.manifest.start, true);
    const folder = temporaryDirectory("tsonic-rust-client-");
    const root = join(folder, "out", "rust");
    const paths = new Set();
    for (const file of project.files) {
        const destination = resolve(root, file.path);
        assert.ok(destination.startsWith(root + sep) && destination.endsWith(".rs"), file.path);
        assert.ok(!paths.has(destination), destination);
        paths.add(destination);
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, file.text);
    }
    assert.ok(paths.has(join(root, "main.rs")));
    writeFileSync(
        join(folder, "Cargo.toml"),
        `[package]
name = "application"
version = "0.0.0"
publish = false
edition = "2024"

[[bin]]
name = "application"
path = "out/rust/main.rs"

[dependencies]
tsonic_runtime = { path = ${JSON.stringify(runtime)} }

[profile.release]
panic = "abort"
`,
    );
    if (project.files.some(file => file.text.includes("platform_rust::"))) {
        stagePlatform(folder, runtime);
    }
    return folder;
}

export function target(folder) {
    return process.env.CARGO_TARGET_DIR ? resolve(process.env.CARGO_TARGET_DIR) : join(folder, "target");
}

function settings(cwd, env) {
    return {
        cwd,
        encoding: "utf8",
        timeout: 120_000,
        maxBuffer: 32 * 1024 * 1024,
        env: {
            ...process.env,
            CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS ?? "1",
            CARGO_TARGET_DIR: target(cwd),
            ...env,
        },
    };
}

export function executeAsync(cwd, tool, args, env = {}) {
    return new Promise((resolve, reject) => {
        const child = execFile(tool, args, settings(cwd, env), (error, stdout, stderr) => {
            if (error && (error.killed || error.signal || !Number.isInteger(error.code))) {
                return reject(error);
            }
            resolve({ status: error?.code ?? 0, stdout, stderr });
        });
        child.stdin.end();
    });
}

export function execute(cwd, tool, args, env = {}) {
    const child = spawnSync(tool, args, settings(cwd, env));
    if (child.error) {
        throw child.error;
    }
    assert.equal(child.signal, null, child.stderr);
    return child;
}

export function build(folder, release, name = "application") {
    const profile = release ? ["--release"] : [];
    const built = execute(folder, "cargo", ["build", "--keep-going", "--quiet", "--offline", ...profile]);
    assert.equal(built.status, 0, built.stderr);
    assert.equal(built.stderr, "");
    return join(target(folder), release ? "release" : "debug", name);
}

// Check the authored declarations through the project policy. Generated
// support and all other diagnostics remain the responsibility of the writer.
function buildWithWarnings(folder, args) {
    return execute(folder, "cargo", args, {
        RUSTC_WORKSPACE_WRAPPER: fileURLToPath(new URL("./warnings.sh", import.meta.url)),
    });
}

// Builds a program of the author. Rust reports a write that the program itself never reads, and the writer keeps it.
export function buildAuthored(folder, files) {
    const built = buildWithWarnings(folder, ["build", "--quiet", "--offline", "--message-format=json"]);
    const messages = built.stdout
        .split("\n")
        .filter(Boolean)
        .map(line => JSON.parse(line))
        .filter(event => event.reason === "compiler-message" && ["warning", "error"].includes(event.message.level));
    const other = messages.filter(({ message }) => {
        const spans = message.spans.map(span => ({ ...span, file_name: resolve(folder, span.file_name) }));
        return sourceWarning({ ...message, spans }, join(folder, "out/rust"), files) === null;
    });
    assert.equal(other.map(event => event.message.rendered ?? event.message.message).join("\n"), "");
    assert.equal(built.status, 0, built.stderr);
    return join(target(folder), "debug", "application");
}

// One diagnostic can name several unread fields. Require all its spans to
// point at recorded item declarations, including the actual spelling in each span.
function unusedItems(primary, folder, files) {
    if (primary.length === 0) {
        return null;
    }
    const sites = [];
    for (const span of primary) {
        if (span.expansion || span.text?.length !== 1 || span.line_start !== span.line_end) {
            return null;
        }
        const word = Array.from(span.text[0].text)
            .slice(span.column_start - 1, span.column_end - 1)
            .join("");
        const file = files.find(file => resolve(folder, file.path) === resolve(span.file_name));
        const matches = file?.authored?.filter(row => {
            if (!row.item || !row.declaration || row.line !== span.line_start) {
                return false;
            }
            if (!row.union) {
                return row.word === word;
            }
            // Every selected alternative is a single-field tuple variant.
            // Use its recorded declaration, never the name of a type in the diagnostic.
            const line = span.text[0].text;
            if (file.text.split("\n")[row.line - 1] !== line) {
                return false;
            }
            const before = Array.from(line)
                .slice(0, span.column_start - 1)
                .join("");
            const after = Array.from(line)
                .slice(span.column_end - 1)
                .join("");
            if (before === "    " && word === row.word) {
                return after.startsWith("(") && after.endsWith("),");
            }
            return before === "    " + row.word + "(" && after === "),";
        });
        if (matches?.length !== 1) {
            return null;
        }
        const site = { file: file.path, line: span.line_start, column: span.column_start, word };
        const row = matches[0];
        if (row.union) {
            site.union = row.union;
            site.arm = row.word;
            site.payload = span.column_start === 5 ? null : 0;
        }
        sites.push(site);
    }
    return { code: "dead_code", sites };
}

// A generated write to an authored local is still a compiler diagnostic.
// Use only the primary span and the writer's record of this exact operation.
export function sourceWarning(message, folder, files) {
    const code = message.code?.code;
    if (
        message.level !== "warning" ||
        !files ||
        !["dead_code", "unused_variables", "unused_assignments"].includes(code)
    ) {
        return null;
    }
    const primary = message.spans.filter(span => span.is_primary);
    if (code === "dead_code") {
        return unusedItems(primary, folder, files);
    }
    // rustc reports the parameter of an async function inside its own desugaring. A macro is another matter.
    const expanded = primary[0]?.expansion?.macro_decl_name;
    if (primary.length !== 1 || (expanded !== undefined && !expanded.startsWith("desugaring of "))) {
        return null;
    }
    const span = primary[0];
    const file = files.find(file => resolve(folder, file.path) === resolve(span.file_name));
    const word = /`([^`]+)`/.exec(message.message)?.[1];
    if (!file || !word) {
        return null;
    }
    const sites = file.authored?.filter(
        row =>
            !row.item &&
            row.line === span.line_start &&
            (row.word === word || row.word === "r#" + word) &&
            (code === "unused_variables" ? row.declaration : row.write),
    );
    if (sites?.length !== 1) {
        return null;
    }
    return { code, file: file.path, line: span.line_start, column: span.column_start, word };
}

// Only a diagnostic belonging to a generated case can be isolated. A
// failure of Cargo, the runtime or the driver must fail the whole build.
export function buildCalls(folder, release, checkOnly, sources = new Map(), name = "calls") {
    const profile = release ? ["--release"] : [];
    const built = buildWithWarnings(folder, [
        checkOnly ? "check" : "build",
        "--keep-going",
        "--quiet",
        "--offline",
        "--message-format=json",
        ...profile,
    ]);
    const rejected = new Map();
    const warnings = new Map();
    const other = [];
    for (const line of built.stdout.split("\n")) {
        if (!line) {
            continue;
        }
        const event = JSON.parse(line);
        if (event.reason !== "compiler-message") {
            continue;
        }
        if (!["warning", "error"].includes(event.message.level)) {
            continue;
        }
        const text = event.message.rendered ?? event.message.message;
        const match = /^case_(\d+)$/.exec(event.target.name);
        const index = name === "public_client" && event.target.name === "library" ? 0 : match ? Number(match[1]) : null;
        if (
            index === null ||
            realpathSync(event.target.src_path) !== join(realpathSync(folder), event.target.name, "lib.rs")
        ) {
            other.push(text);
            continue;
        }
        const message = event.message;
        const spans = message.spans.map(span => ({ ...span, file_name: resolve(folder, span.file_name) }));
        const warning = sourceWarning({ ...message, spans }, join(folder, event.target.name), sources.get(index));
        if (warning) {
            if (!warnings.has(index)) {
                warnings.set(index, []);
            }
            warnings.get(index).push(warning);
        } else if (!rejected.has(index)) {
            rejected.set(index, text);
        }
    }
    assert.equal(other.length, 0, other.join("\n"));
    if (rejected.size) {
        return { rejected, warnings };
    }
    assert.equal(built.status, 0, built.stderr);
    assert.equal(built.stderr, "");
    return { executable: join(target(folder), release ? "release" : "debug", name), warnings };
}

export function runClient(project, client, release = false) {
    const dir = temporaryDirectory("rust-public-");
    function write(name, text) {
        const file = join(dir, name);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
    }
    for (const file of project.files) {
        const driver = file.path === "lib.rs" && !project.frame && client.includes("library::case_driver::");
        write("library/" + file.path, file.text + (driver ? frameModule : ""));
    }
    const dependency = `tsonic_runtime = { path = ${JSON.stringify(runtime)} }`;
    write(
        "library/Cargo.toml",
        `[package]
name = "library"
edition = "2024"
version = "0.1.0"
[lib]
path = "lib.rs"
[dependencies]
${dependency}
`,
    );
    write(
        "Cargo.toml",
        `[workspace]
members = ["library"]

[package]
name = "public_client"
edition = "2024"
version = "0.1.0"
[dependencies]
library = { path = "library" }
${dependency}
`,
    );
    if (project.files.some(file => file.text.includes("platform_rust::"))) {
        stagePlatform(join(dir, "library"), runtime);
    }
    write("src/main.rs", client);
    const built = buildCalls(dir, release, false, new Map([[0, project.files]]), "public_client");
    assert.equal(built.rejected?.get(0), undefined, built.rejected?.get(0));
    const warnings = built.warnings.get(0) ?? [];
    if (warnings.length) {
        const variables = warnings.filter(warning => warning.code === "unused_variables").length;
        console.info(
            "Rust source warnings",
            "unused_variables",
            variables,
            "unused_assignments",
            warnings.filter(warning => warning.code === "unused_assignments").length,
            "dead_code",
            warnings.filter(warning => warning.code === "dead_code").length,
        );
    }
    const result = execute(dir, built.executable, []);
    assert.equal(result.status, 0, result.stderr);
}
