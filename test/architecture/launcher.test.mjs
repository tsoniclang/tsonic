import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { find, isTarget, placesOf, startOf } from "../../launcher/program.mjs";

const start = fileURLToPath(new URL("../../launcher/start.mjs", import.meta.url));
const work = realpathSync(mkdtempSync(join(tmpdir(), "tsonic launcher ")));
after(() => rmSync(work, { recursive: true }));

// A program that says how it was started.
const report = name => `console.log(JSON.stringify([${JSON.stringify(name)}, process.cwd(), process.argv.slice(2)]));`;

function program(folder, name, text, mode = 0o755) {
    mkdirSync(folder, { recursive: true });
    const path = join(folder, name);
    writeFileSync(path, "#!/usr/bin/env node\n" + text + "\n");
    chmodSync(path, mode);
    return path;
}

function project(name, text) {
    const folder = join(work, name);
    mkdirSync(folder);
    if (text !== undefined) program(join(folder, "node_modules/.bin"), "tsonic-js", text);
    return folder;
}

// The search path has the folder of Node, for the first line of the stand-ins.
const paths = (...folders) => ({ ...process.env, PATH: [...folders, dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter) });
const run = (cwd, words, options = {}) => spawnSync(process.execPath, [start, ...words], { cwd, encoding: "utf8", env: paths(), ...options });

test("the program gets its arguments as they are, and the folder", () => {
    const folder = project("two words", report("project")), words = ["build", "a b", "", "\"q\"", "$HOME *", "--help", "back\\slash", "new\nline", "ä"];
    const { status, stdout, stderr } = run(folder, ["js", ...words]);
    assert.deepEqual([status, JSON.parse(stdout), stderr], [0, ["project", folder, words], ""]);
});

test("input, both outputs and the exit code are those of the program", () => {
    const folder = project("codes", `import { readFileSync } from "node:fs";
process.stdout.write("out " + readFileSync(0, "utf8")); process.stderr.write("err"); process.exitCode = Number(process.argv[2]);`);
    writeFileSync(join(folder, "package.json"), '{ "type": "module" }');
    for (const code of [0, 1, 2, 3, 77]) {
        const { status, stdout, stderr } = run(folder, ["js", String(code)], { input: "text" });
        assert.deepEqual([status, stdout, stderr], [code, "out text", "err"]);
    }
});

test("the nearest node_modules/.bin comes first, then those above it, then the search path in its order", () => {
    const folder = project("order", report("above")), inner = join(folder, "packages/one"), first = join(work, "first"), second = join(work, "second");
    mkdirSync(inner, { recursive: true });
    for (const [name, at] of [["first", first], ["second", second]]) for (const target of ["js", "other"]) program(at, "tsonic-" + target, report(name));
    const started = (cwd, target) => JSON.parse(run(cwd, [target], { env: paths(first, second) }).stdout)[0];
    assert.equal(started(inner, "js"), "above");
    program(join(inner, "node_modules/.bin"), "tsonic-js", report("inner"));
    assert.equal(started(inner, "js"), "inner");
    assert.equal(started(inner, "other"), "first");
});

test("a folder and a file that cannot be started are passed over", () => {
    const folder = project("passed"), bin = join(folder, "node_modules/.bin"), other = join(work, "passed over");
    mkdirSync(join(bin, "tsonic-one"), { recursive: true });
    program(bin, "tsonic-two", report("no"), 0o644);
    for (const name of ["one", "two"]) {
        program(other, "tsonic-" + name, report("yes"));
        assert.equal(JSON.parse(run(folder, [name], { env: paths(other) }).stdout)[0], "yes");
    }
});

test("a program that is missing is named, and for JavaScript the package", () => {
    const folder = project("empty");
    const js = run(folder, ["js", "build"]);
    assert.deepEqual([js.status, js.stdout], [2, ""]);
    assert.match(js.stderr, /no program tsonic-js .*\n.*npm install --save-dev @tsonic\/javascript\n$/);
    for (const target of ["cil", "nothing", "constructor"]) {
        const { status, stdout, stderr } = run(folder, [target, "build"]);
        assert.deepEqual([status, stdout], [2, ""]);
        assert.match(stderr, new RegExp(`no program tsonic-${target} [^]*Usage: tsonic TARGET`));
        assert.doesNotMatch(stderr, /npm install/);
    }
});

test("the help names no target that is not there", () => {
    const folder = project("help"), { status, stdout, stderr } = run(folder, ["--help"]);
    assert.deepEqual([status, stderr], [0, ""]);
    assert.match(stdout, /^Usage: tsonic TARGET/);
    assert.doesNotMatch(stdout + readFileSync(new URL("../../launcher/README.md", import.meta.url), "utf8"), /cil|mojo|rust/i);
    for (const words of [[], ["--version"], [""], ["../js"], ["JS"], ["js/x", "build"]]) {
        assert.deepEqual([run(folder, words).status, run(folder, words).stderr], [2, stdout]);
    }
});

test("a signal reaches the program, whose answer is the result", async () => {
    const folder = project("signals", `if (process.argv[2] === "own") process.on("SIGTERM", () => { console.log("closed"); process.exit(5); });
setInterval(() => {}, 1000); console.log("ready");`);
    for (const [words, signal, result] of [[["own"], "SIGTERM", [5, null, "ready\nclosed\n"]], [["none"], "SIGTERM", [null, "SIGTERM", "ready\n"]],
        [["none"], "SIGINT", [null, "SIGINT", "ready\n"]], [["none"], "SIGHUP", [null, "SIGHUP", "ready\n"]]]) {
        const child = spawn(process.execPath, [start, "js", ...words], { cwd: folder, env: paths(), stdio: ["ignore", "pipe", "inherit"] });
        let text = "";
        child.stdout.setEncoding("utf8").on("data", part => {
            if (text === "") child.kill(signal);
            text += part;
        });
        const ended = await new Promise(done => child.on("close", (...values) => done(values)));
        assert.deepEqual([...ended, text], result);
    }
});

test("the command works through the link that npm makes", () => {
    const folder = project("linked", report("project")), link = join(folder, "node_modules/.bin/tsonic");
    symlinkSync(start, link);
    const { status, stdout } = spawnSync(link, ["js", "check"], { cwd: folder, encoding: "utf8", env: paths() });
    assert.deepEqual([status, JSON.parse(stdout)[2]], [0, ["check"]]);
});

test("on Windows the program ends in .exe or .cmd", () => {
    const system = { platform: "win32", folder: "C:\\work\\app", path: "C:\\tools;;D:\\more tools" };
    assert.deepEqual(placesOf("tsonic-js", system), ["C:\\work\\app\\node_modules\\.bin", "C:\\work\\node_modules\\.bin", "C:\\node_modules\\.bin", "C:\\tools", "D:\\more tools"]
        .flatMap(folder => [folder + "\\tsonic-js.exe", folder + "\\tsonic-js.cmd"]));
    assert.deepEqual(placesOf("tsonic-js", { platform: "linux", folder: "/a/b", path: "/bin::/c" }),
        ["/a/b/node_modules/.bin", "/a/node_modules/.bin", "/node_modules/.bin", "/bin", "/c"].map(folder => folder + "/tsonic-js"));
    assert.equal(find("tsonic-none", { platform: "win32", folder: "C:\\", path: undefined }), null);
    assert.ok(isTarget("js") && !isTarget("js build"));
    const exe = startOf("C:\\tools\\tsonic-csharp.exe", ["a b"], { platform: "win32" });
    assert.deepEqual(exe, { file: "C:\\tools\\tsonic-csharp.exe", words: ["a b"], options: {} });
});

// One reading of a line by cmd.exe. The line has no text in quotes, because each quote has a `^` before it.
function command(line) {
    assert.doesNotMatch(line.replace(/\^[^]/g, ""), /["&|<>()%!]/);
    return line.replace(/\^([^])/g, "$1");
}

// The arguments as a program for Windows takes them out of its line.
function argumentsOf(line) {
    const words = [];
    let word = null, open = false;
    for (let at = 0; at < line.length;) {
        const slashes = line.slice(at).match(/^\\*/)[0].length, next = line[at + slashes];
        if (slashes > 0) {
            word = (word ?? "") + "\\".repeat(next === '"' ? slashes >> 1 : slashes);
            at += slashes;
            if (next === '"' && slashes % 2 === 1) { word += '"'; at += 1; }
        } else if (next === '"') { open = !open; word ??= ""; at += 1; }
        else if (next === " " && !open) { if (word !== null) words.push(word); word = null; at += 1; }
        else { word = (word ?? "") + next; at += 1; }
    }
    return word === null ? words : [...words, word];
}

test("a file of commands gets the same arguments after both readings of cmd.exe", () => {
    const path = "C:\\my work\\node_modules\\.bin\\tsonic-js.cmd", system = { platform: "win32", shell: "C:\\Windows\\cmd.exe" };
    const words = ["build", "a b", "", '"', 'a"b c', "\\", "a\\", 'a\\"', "a\\\\ b\\", "%PATH%", "^", "^^ &", "a&calc", "|<>()!", "x;y,z=*?", "ä 日"];
    for (const list of [[], words, ...words.map(word => [word])]) {
        const { file, words: [d, s, c, line], options } = startOf(path, list, system);
        assert.deepEqual([file, d, s, c, options], [system.shell, "/d", "/s", "/c", { windowsVerbatimArguments: true }]);
        // With /s the first and the last quote are taken away.
        const inner = line.slice(1, -1), end = inner.indexOf(".cmd") + 4;
        assert.equal(command(inner.slice(0, end)), path);
        assert.deepEqual(argumentsOf(command(command(inner.slice(end)))), list);
    }
    assert.equal(startOf(path, ["a\nb"], system), null);
});
