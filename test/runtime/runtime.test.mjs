import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, readdirSync, writeFileSync } from "node:fs";
import test from "node:test";
import { buildMojo, join, limited, scratch, supervised, memoryCheck, threadCheck } from "../support/build.mjs";
import { writePatterns } from "../support/patterns.mjs";

const folder = scratch("runtime"), options = ["-I", folder];
cpSync("dist/mojo/tsonic_runtime", join(folder, "tsonic_runtime"), { recursive: true });
cpSync("test/runtime", folder, { recursive: true });

test("an ordinary scalar cannot acquire interior write access", () => {
    const path = join(folder, "plain.mojo");
    writeFileSync(path, [
        "from tsonic_runtime.place import lendstate",
        "def main():",
        "    var n: UInt32 = 42",
        "    _ = lendstate(n)",
    ].join("\n") + "\n");
    assert.throws(() => buildMojo(path, options), /no matching function in call to 'lendstate'/);
});

test("a real exit 124 and expiry with identical output are distinct", () => {
    const mac = process.platform === "darwin";
    const runner = mac ? process.execPath : "timeout";
    const prefix = mac ? [join(import.meta.dirname, "../support/darwin.mjs"), "1", "160"] : ["--kill-after=2s", "1"];
    function run(command, expired) {
        const { words, completed } = supervised("/bin/sh", ["-c", command], runner, prefix);
        const child = spawnSync(runner, words, { encoding: "utf8" });
        assert.ifError(child.error);
        const result = { code: child.status, out: child.stdout, errors: child.stderr };
        assert.equal(result.code, 124, result.errors);
        if (expired) assert.throws(() => completed(result), /did not confirm completion/);
        else assert.equal(completed(result), result);
        return result;
    }
    const printed = mac ? "echo 'Time exceeded 1 s' >&2; " : "";
    assert.deepEqual(run(printed + "exit 124", false), run("sleep 8", true));
});

if (process.platform === "darwin") test("the Darwin supervisor preserves a timeout when the command forks", () => {
    const guard = join(import.meta.dirname, "../support/darwin.mjs");
    for (const command of ["sleep 8 & wait", "sleep 8 >/dev/null 2>&1 & exit 0"]) {
        const child = spawnSync(process.execPath, [guard, "1", "160", "/bin/sh", "-c", command], { encoding: "utf8" });
        assert.ifError(child.error);
        assert.equal(child.status, 124, child.stderr);
        assert.equal(child.stderr, "Time exceeded 1 s\n");
    }
});

// The engine of patterns against Node. A version of Node with other tables of Unicode cannot tell what is right.
const rows = join(folder, "patterns"), inputs = { "pattern.mojo": [rows] };
test("the rows for patterns", context => {
    if (writePatterns(rows, 60000) === null) context.skip("needs a version of Node with Unicode 17.0");
});

// Those that start threads.
const threaded = ["loop.mojo", "shared.mojo"];

// Each program tests one file and prints how much it checked. It ends with the code 1 after a wrong result.
const builds = [
    { name: "-O3", flags: ["-O3"] }, memoryCheck(),
    threadCheck()
];
for (const file of readdirSync("test/runtime").filter(name => name.endsWith(".mojo")).sort()) for (const check of builds) {
    if (check.name === "thread" && !threaded.includes(file)) continue;
    test(file + " " + check.name, context => {
        const program = buildMojo(join(folder, file), [...options, ...check.flags]);
        if (file === "events.mojo") return events(program, check);
        if (check.name === "-O3" && file === "values.mojo") {
            const tooLarge = limited(program, ["count-overflow"]);
            assert.notEqual(tooLarge.code, 0);
            assert.match(tooLarge.out, /ABORT: .*collection too large/);
        }
        if (check.name === "-O3" && file === "shared.mojo") {
            for (const action of ["copy", "promote", "zero"]) for (const mode of [[], ["atomic"]]) {
                const result = limited(program, [action, ...mode]);
                assert.notEqual(result.code, 0);
                assert.match(result.out, action === "zero" ? /ABORT: .*adding an owner after the last release/ : /ABORT: .*too many owners/);
            }
        }
        if (check.name === "-O3" && file === "pattern.mojo") {
            const beyond = limited(program, ["too-long"]);
            assert.notEqual(beyond.code, 0);
            assert.match(beyond.out, /ABORT: .*2147483647 bytes/);
        }
        const { code, out, errors } = limited(program, inputs[file] ?? [], {}, check);
        context.diagnostic(out.trim());
        assert.equal(code, 0, out + errors.slice(0, 4000));
    });
}

function events(program, check) {
    for (const [mode, message] of [["two-endings", "a second hook for program end"], ["two-handlers", "a second hook for uncaught errors"]]) {
        const { code, out } = limited(program, [mode], {}, check);
        assert.notEqual(code, 0, mode);
        assert.ok(out.startsWith("ABORT: ") && out.endsWith(message + "\n"), mode + "\n" + out);
    }
    const ended = "before 0\nexit 0\ndrop\nend\n";
    for (const [mode, status, output, error = ""] of [
        ["normal", 0, "before 0\nexit 0\ncancel\nend\n"],
        ["status", 7, "before 2\nexit 4\nend\n"],
        ["accept-task", 0, "finish fail\ntask later\nfinish save\ndrop\n"],
        ["reject-task", 1, "finish fail\nclose save\n", "Error: later\n    at T\n"],
        ["accept-main", 0, "error main\nfinish save\ndrop\n"],
        ["reject-main", 1, "close save\n", "Error: main\n    at M\n"],
        ["waiting", 1, "finish fail\nclose main\nclose save\n", "Error: later\n    at T\n"],
        ["twice", 1, "finish fail\ntask later\nclose twice\nerror closed\nclose save\ndrop\n", "Error: later\n    at T\n"],
        ["plain", 1, "", "Error: main\n    at M\n"],
        ["unhandled", 1, "exit 1\nend\n", "Error: main\n    at M\n"],
        ["handled", 0, "error main\n" + ended],
        ["handler", 0, "alarm\ncancel\nerror alarm\nalarm\ncancel\ncontinued\n" + ended],
        ["task", 0, "task rejected\ncontinued\n" + ended],
        ["declined", 1, "alarm\ncancel\nerror alarm\nexit 1\ncancel\ndrop\nend\n", "Error: alarm\n    at A\n"],
        ["listener", 1, "alarm\ncancel\nerror alarm\nexit 1\ncancel\ndrop\nend\n", "Error: listener\n    at L\n"],
        ["before-error", 1, "before 0\nexit 1\nend\n", "Error: before\n    at B\n"],
        ["exit-error", 0, "error main\nbefore 0\nexit 0\nerror exit\ndrop\nend\n"],
        ["release", 1, "error main\nbefore 0\nexit 0\nerror exit\ndrop\nend\n", "Error: release\n    at R\n"],
        ["immediate", 3, ""],
        ["direct", 5, "exit 5\n"],
        ["clear", 0, "exit 5\n"],
        ["direct-before", 12, "before 0\nexit 12\n"],
        ["inside", 6, "before 0\nexit 0\n"],
        ["direct-error", 1, "exit 5\n", "Error: exit\n    at E\n"],
        ["only-errors", 0, "error alone\ndrop\n"],
        ["worker", 0, "worker\nbefore 0\nexit 0\nend\n"],
        ["detached", 0, "detached\n"],
    ]) {
        const { code, out, errors } = limited(program, [mode], {}, check);
        assert.deepEqual({ code, out, errors }, { code: status, out: output, errors: error }, mode + "\n" + errors);
    }
}
