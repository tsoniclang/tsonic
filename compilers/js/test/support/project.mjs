import { program } from "../../command/reader.mjs";
import assert from "node:assert/strict";
import { after } from "node:test";
import { spawnSync } from "node:child_process";
import {
    copyFileSync,
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Common and platform sources imported by the command's driver.
export const preludeModules = 43;

// The command of the package, as it was built.
export const command = fileURLToPath(new URL("start.mjs", import.meta.resolve("@tsonic/javascript")));

// Keep package roots inside this installation so that npm lookup from common
// reaches the same platform as the wrapper. Link only their immutable contents.
export function installCommand(folder, replace) {
    const root = dirname(dirname(command));
    const modules = join(folder, "node_modules/@tsonic");
    const wrapper = join(modules, "javascript");
    mkdirSync(wrapper, { recursive: true });
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    if (replace) {
        replace(manifest);
    }
    writeFileSync(join(wrapper, "package.json"), JSON.stringify(manifest));
    symlinkSync(join(root, "dist"), join(wrapper, "dist"), "dir");
    for (const name of ["common", "node-js", "platform-js"]) {
        const from = join(root, "node_modules/@tsonic", name);
        const to = join(modules, name);
        mkdirSync(to);
        for (const file of ["package.json", "tsonic.json"]) {
            copyFileSync(join(from, file), join(to, file));
        }
        if (existsSync(join(from, "node-types"))) {
            // A symlink to the source package would resolve its imports against
            // a second copy of these declarations, changing nominal identity.
            cpSync(join(from, "src"), join(to, "src"), { recursive: true });
            cpSync(join(from, "node-types"), join(to, "node-types"), { recursive: true });
        } else {
            symlinkSync(join(from, "src"), join(to, "src"), "dir");
        }
    }
}

export function sandbox(files = {}, dependencies = {}) {
    const parent = resolve(process.env.TMPDIR || ".temp");
    mkdirSync(parent, { recursive: true });
    const folder = mkdtempSync(join(parent, "tsonic-js-"));
    after(() => rmSync(folder, { recursive: true, force: true }));
    installCommand(folder);
    const cwd = join(folder, "project");
    mkdirSync(cwd);
    const manifest = { type: "module", private: true };
    if (Object.keys(dependencies).length) {
        manifest.dependencies = dependencies;
    }
    write(cwd, "package.json", JSON.stringify(manifest));
    for (const [file, text] of Object.entries(files)) {
        write(cwd, file, text);
    }
    return cwd;
}

export function write(cwd, file, text) {
    writeFileSync(join(cwd, file), text, { flag: "wx" });
}

export function run(cwd, args, { env = {}, status = 0 } = {}) {
    const result = spawnSync(process.execPath, args, {
        cwd,
        timeout: args[0] === command ? 60_000 : 15_000,
        encoding: "utf8",
        env: { ...process.env, FAIL_OBSERVATION: "0", ...env },
    });
    assert.ifError(result.error);
    assert.equal(result.status, status, args.join(" ") + "\n" + result.stdout + result.stderr);
    if (status === 0) {
        assert.equal(result.stderr, "");
    }
    return result;
}

// The files that some files of the output import, directly or through others.
function imported(out, files) {
    const found = new Set(files);
    for (const file of found) {
        const text = readFileSync(join(out, file), "utf8");
        for (const [, path] of text.matchAll(/^(?:import|export) .*?"(\.[^"]+)";$/gm)) {
            const target = relative(out, resolve(out, dirname(file), path));
            if (!target.startsWith("..")) {
                found.add(target);
            }
        }
    }
    return found;
}

let serial = 0;

// Run real files so a worker never inherits --input-type or a test runner.
export function execute(cwd, source, worker = false, options) {
    const file = "run" + serial++ + ".mjs";
    write(cwd, file, source);
    if (!worker) {
        return run(cwd, [file], options);
    }
    const launch = "launch" + serial++ + ".mjs";
    write(
        cwd,
        launch,
        'import { Worker } from "node:worker_threads";\n' + 'new Worker(new URL("./' + file + '", import.meta.url));\n',
    );
    return run(cwd, [launch], options);
}

// The settings of a project with its sources in the folder itself: an application whose `main` is in `root`, or functions
// `names` of `root` for callers in JavaScript. The output is the folder `output`. `settings` has further fields.
export function settingsOf({ root = "main.ts", names, worker = false, output = "out", settings = {} } = {}) {
    const target = { ...(worker ? { worker } : {}), ...(names ? { exports: { [root]: names } } : {}) };
    return { ...(names ? {} : { main: root }), targets: { js: target }, source: ".", output, ...settings };
}

// Writes these settings and starts the command. `status` is the expected exit code.
export function build(cwd, options = {}, status = 0) {
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify(settingsOf(options)) + "\n");
    return run(cwd, [command, "build"], { status });
}

export function installed(source, names, settings = {}) {
    const cwd = sandbox({ "main.ts": source }, { "@tsonic/common": "*" });
    return compile({}, { cwd, names, settings: { autoImport: ["lang:all"], ...settings } });
}

export function compile(files, options = {}) {
    const { cwd = sandbox(files, options.dependencies), root, names, worker, settings, reject } = options;
    const { stdout, stderr } = build(cwd, { root, names, worker, settings }, reject ? 1 : 0),
        out = join(cwd, "out");
    if (reject) {
        assert.equal(stdout, "");
        assert.equal(existsSync(out), false);
        assert.match(stderr, reject);
        return { cwd, stderr };
    }
    const manifest = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
    assert.equal(manifest.profile, worker ? "NodeWorker" : "Node");
    assert.equal(manifest.target, "js");
    assert.equal(manifest.program, program());
    assert.equal(manifest.start, names ? null : "start.mjs");
    const modules = readdirSync(out).filter(file => /^module\d+\.mjs$/.test(file));
    assert.ok(modules.length > 0);
    const launchers = names ? [] : ["start.mjs"];
    const runtime = existsSync(join(out, "runtime")) ? readdirSync(join(out, "runtime")).sort() : [];
    const declarations = [];
    if (names) {
        const roots = new Set(manifest.exports.map(row => row.module));
        for (const root of roots) {
            const stem = root.slice(0, -4);
            declarations.push(stem + ".d.ts", stem + ".d.mts");
            for (const row of manifest.exports) {
                if (row.module === root) {
                    assert.equal(row.types, stem + ".d.ts");
                }
            }
        }
        if (declarations.some(path => readFileSync(join(out, path), "utf8").includes('import("./handles.js")'))) {
            declarations.push("handles.d.ts");
        }
    }
    const top = [
        ".tsonic",
        ...declarations,
        ...modules,
        ...modules.map(module => module + ".map"),
        ...launchers,
        "manifest.json",
        ...(runtime.length > 0 ? ["runtime"] : []),
    ];
    assert.deepEqual(readdirSync(out).sort(), top.sort());
    const used = [...imported(out, [...modules, ...launchers])].filter(file => file.startsWith("runtime"));
    assert.deepEqual(used.map(file => basename(file)).sort(), runtime);
    assert.equal(stdout, "Wrote out\n" + (names ? "" : "node out/start.mjs\n"));
    return { cwd, modules, manifest, worker, runtime };
}

export function inert({ cwd, modules, worker }) {
    for (const dynamic of [false, true]) {
        const loads = modules.map(file =>
            dynamic ? 'await import("./out/' + file + '");' : 'import "./out/' + file + '";',
        );
        assert.equal(execute(cwd, loads.join("\n"), worker).stdout, "");
    }
}

// The text of a module of the output, for a test of what it costs.
export function text({ cwd }, file) {
    return readFileSync(join(cwd, "out", file), "utf8");
}

export function exercise({ cwd, manifest, worker }, body, options) {
    const path = "./out/" + manifest.exports[0].module;
    const script = 'import assert from "node:assert/strict";\nimport * as api from "' + path + '";\n' + body;
    assert.equal(execute(cwd, script, worker, options).stdout, "");
}
