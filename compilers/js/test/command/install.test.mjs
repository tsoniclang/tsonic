import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { preludeModules } from "../support/project.mjs";

// Install the checkout packages offline. The folders are outside of this repository, so
// nothing is found in a folder above them. The released bootstrap runs on Linux. On macOS use
// the Linux build and check both its source and output digests in the fresh package.
const work = mkdtempSync(join(tmpdir(), "tsonic-install-")),
    packs = join(work, "packs"),
    sources = join(work, "sources");
after(() => rmSync(work, { recursive: true }));

function npm(cwd, ...words) {
    const { status, stdout, stderr, error } = spawnSync(
        words[0] === "npx" ? "npx" : "npm",
        words[0] === "npx" ? words.slice(1) : words,
        {
            cwd,
            encoding: "utf8",
            timeout: words[0] === "run" || words[0] === "pack" ? 480_000 : 120_000,
            env: { ...process.env, npm_config_offline: "true", npm_config_audit: "false", npm_config_fund: "false" },
        },
    );
    assert.ifError(error);
    assert.equal(status, 0, words.join(" ") + "\n" + stdout + stderr);
    return stdout;
}
const node = (cwd, ...words) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, words, { cwd, encoding: "utf8", timeout: 30_000 });
    return { status, stdout, stderr };
};
function write(root, files) {
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(
            join(root, path),
            typeof content === "string" ? content : JSON.stringify(content, null, 4) + "\n",
        );
    }
}
// The path of the file with the package of a folder.
const pack = folder => join(packs, npm(packs, "pack", folder, "--silent").trim().split("\n").at(-1));
function packCommand(folder) {
    const files = ["package.json", "README.md", "LICENSE"];
    function include(path) {
        const source = join(folder, path);
        if (statSync(source).isDirectory()) {
            for (const child of readdirSync(source)) {
                include(path + "/" + child);
            }
        } else {
            files.push(path);
        }
    }
    for (const path of JSON.parse(readFileSync(join(folder, "package.json"), "utf8")).files) {
        include(path);
    }
    const [packed] = JSON.parse(npm(packs, "pack", folder, "--silent", "--json"));
    assert.deepEqual(packed.files.map(file => file.path).sort(), files.sort());
    return join(packs, packed.filename);
}

function installed(name, files, ...packages) {
    const at = join(work, name);
    write(at, files);
    npm(at, "install", "--ignore-scripts", ...packages);
    return at;
}

const modules = resolve("node_modules"),
    specifiers = at =>
        new Set(JSON.parse(readFileSync(join(at, "manifest.json"), "utf8")).bindings.map(row => row.specifier));
let command, counting, needed;
before(() => {
    mkdirSync(packs);
    const fresh = join(sources, "tsonic-js");
    for (const name of [
        "LICENSE",
        "README.md",
        "package.json",
        "command",
        "build",
        "examples",
        "reader",
        "runtime",
        "src",
    ]) {
        cpSync(name, join(fresh, name), { recursive: true });
    }
    symlinkSync(modules, join(fresh, "node_modules"));
    assert.ok(!existsSync(join(fresh, "dist")) && !existsSync(join(fresh, ".temp")));
    if (process.platform === "darwin") {
        cpSync("dist", join(fresh, "dist"), { recursive: true });
        npm(fresh, "run", "prepack");
    } else {
        npm(fresh, "run", "build");
    }
    command = packCommand(fresh);
    const { packages } = JSON.parse(readFileSync("package-lock.json"));
    const dependencies = new Map(Object.entries(packages[""].dependencies));
    needed = [];
    for (const [name, expected] of dependencies) {
        const entry = packages["node_modules/" + name];
        assert.ok(entry, "Missing lockfile package " + name);
        const location = entry.link ? resolve(entry.resolved) : join(modules, name);
        const found = JSON.parse(readFileSync(join(location, "package.json")));
        assert.equal(found.name, name);
        assert.equal(found.version, expected);
        for (const [dependency, version] of Object.entries(found.dependencies ?? {})) {
            if (dependencies.has(dependency)) {
                assert.equal(dependencies.get(dependency), version);
            } else {
                dependencies.set(dependency, version);
            }
        }
        needed.push(pack(location));
    }
    write(join(sources, "count"), {
        "package.json": { name: "acme-count", version: "1.0.0", type: "module", files: ["src", "tsonic.json"] },
        "tsonic.json": { name: "count", targets: ["js"] },
        "src/index.ts":
            'import { show } from "./native";\nexport function twice(value: int32): void { show(value * 2); }\n',
        "src/native.ts": `import { attr, native as platform } from "lang:attributes";
import { show as hostShow } from "./provider.js";
attr(platform({ binds: hostShow, fails: false, reenters: false, thread: "any", requires: "nothing" }), { value: platform({ escapes: "no" }) });
export declare function show(value: int32): void;
`,
        "src/provider.js": "export function show(value) { console.log(value); }\n",
    });
    counting = pack(join(sources, "count"));
});

test("the installed command makes, checks and builds a program with a library that has a native file", () => {
    const at = installed(
        "user",
        { "package.json": { name: "user", version: "1.0.0", type: "module" } },
        command,
        counting,
        ...needed,
    );
    assert.equal(
        npm(at, "npx", "tsonic-js", "--version"),
        "tsonic-js " + JSON.parse(readFileSync("package.json", "utf8")).version + "\n",
    );
    const before = readFileSync(join(at, "package.json"), "utf8");
    const help = npm(at, "npx", "tsonic-js", "help");
    assert.match(help, /https:\/\/tsonic\.org\/handbook\/javascript\/build\//);
    assert.equal(
        npm(at, "npx", "tsonic-js", "new"),
        "Wrote tsonic.json\nWrote src/main.ts\nWrote tsconfig.json\n" + help,
    );
    assert.equal(readFileSync(join(at, "package.json"), "utf8"), before);
    assert.equal(npm(at, "npx", "tsonic-js", "check"), `Checked ${preludeModules + 1} modules\n`);
    writeFileSync(
        join(at, "src/main.ts"),
        'import { twice } from "count";\nimport { stdout } from "node:process";\nexport function main(): void { twice(4); stdout().write("end\\n"); }\n',
    );
    assert.equal(npm(at, "npx", "tsonic-js", "build"), "Wrote out/js\nnode out/js/start.mjs\n");
    assert.deepEqual(node(at, "out/js/start.mjs"), { status: 0, stdout: "8\nend\n", stderr: "" });
    const packages = [...specifiers(join(at, "out/js"))].map(name => name.split("/src/")[0]);
    assert.deepEqual(new Set(packages), new Set(["acme-count", "@tsonic/node-js", "@tsonic/platform-js"]));
});

test("a program that is packed and installed starts, with its library beside it", () => {
    const manifest = {
        name: "acme-program",
        version: "1.0.0",
        type: "module",
        bin: { "acme-program": "out/js/start.mjs" },
        files: ["out"],
        dependencies: { "acme-count": "1.0.0" },
    };
    const made = installed(
        "program",
        {
            "package.json": { ...manifest, dependencies: {} },
            "tsonic.json": { main: "src/main.ts", targets: ["js"] },
            "src/main.ts": 'import { twice } from "count";\nexport function main(): void { twice(21); }\n',
        },
        command,
        counting,
        ...needed,
    );
    npm(made, "npx", "tsonic-js", "build");
    write(made, { "package.json": manifest });
    const at = installed("reader", { "package.json": { name: "reader", version: "1.0.0" } }, pack(made), counting);
    assert.deepEqual(
        readdirSync(join(at, "node_modules"))
            .filter(name => !name.startsWith("."))
            .sort(),
        ["acme-count", "acme-program"],
    );
    assert.equal(npm(at, "npx", "acme-program"), "42\n");
});
