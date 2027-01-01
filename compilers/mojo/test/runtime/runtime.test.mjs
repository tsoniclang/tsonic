import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, readdirSync, writeFileSync } from "node:fs";
import test from "node:test";
import { buildMojo, join, limited, scratch, supervised, memoryCheck, threadCheck } from "../support/build.mjs";

const folder = scratch("runtime"),
    options = ["-I", folder];
cpSync("dist/mojo/tsonic_runtime", join(folder, "tsonic_runtime"), { recursive: true });
cpSync("test/runtime", folder, { recursive: true });

test("only an Interior grants raw access through the slots module", () => {
    const path = join(folder, "cell.mojo");
    writeFileSync(
        path,
        [
            "from tsonic_runtime.slots import Interior, accesscell, inspectcell, exclusivecell",
            "def main():",
            "    var cell = Interior[UInt32](UInt32(11))",
            "    accesscell(cell)[] += 2",
            "    print(inspectcell(cell)[])",
            "    exclusivecell(cell)[] += 4",
            "    print(cell^.opencell())",
        ].join("\n") + "\n",
    );
    const result = limited(buildMojo(path, options), []);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, "13\n17\n");
    const invalid = join(folder, "notcell.mojo");
    writeFileSync(
        invalid,
        [
            "from tsonic_runtime.place import _lendinterior",
            "def main():",
            "    var n: UInt32 = 42",
            "    _ = _lendinterior(n)",
        ].join("\n") + "\n",
    );
    assert.throws(() => buildMojo(invalid, options), /invalid call to '_lendinterior'.*'UInt32'.*'Interior\[T\]'/);
});

test("an ordinary scalar cannot acquire interior write access", () => {
    const path = join(folder, "plain.mojo");
    writeFileSync(
        path,
        [
            "from tsonic_runtime.place import _lendstate",
            "def main():",
            "    var n: UInt32 = 42",
            "    _ = _lendstate(n)",
        ].join("\n") + "\n",
    );
    assert.throws(() => buildMojo(path, options), /invalid call to '_lendstate'.*'UInt32'.*'Atomic\[T\]'/);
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
        if (expired) {
            assert.throws(() => completed(result), /did not confirm completion/);
        } else {
            assert.equal(completed(result), result);
        }
        return result;
    }
    const printed = mac ? "echo 'Time exceeded 1 s' >&2; " : "";
    assert.deepEqual(run(printed + "exit 124", false), run("sleep 8", true));
});

if (process.platform === "darwin") {
    test("the Darwin supervisor preserves a timeout when the command forks", () => {
        const guard = join(import.meta.dirname, "../support/darwin.mjs");
        for (const command of ["sleep 8 & wait", "sleep 8 >/dev/null 2>&1 & exit 0"]) {
            const child = spawnSync(process.execPath, [guard, "1", "160", "/bin/sh", "-c", command], {
                encoding: "utf8",
            });
            assert.ifError(child.error);
            assert.equal(child.status, 124, child.stderr);
            assert.equal(child.stderr, "Time exceeded 1 s\n");
        }
    });
}

// Those that start threads.
const threaded = ["claim.mojo", "scope.mojo"];

// Each program tests one file and prints how much it checked. It ends with the code 1 after a wrong result.
// Mojo 1.3 std/memory/arc_pointer.mojo:89-99 pairs a release
// decrement with an acquire fence on the last owner. TSan does not
// model that fence. Match only that destructor for the completion cell
// in claim and scope. A match hides the whole report, including a race
// inside payload destruction, so outcome access must stay under the lock.
function completionCheck() {
    const check = threadCheck();
    const file = join(folder, "completion.supp");
    writeFileSync(file, "race:^std::memory::arc_pointer::ArcPointer::__deinit__(*tsonic_runtime::pool::_Completion\n");
    const options = check.env?.TSAN_OPTIONS ?? process.env.TSAN_OPTIONS;
    const flags = [options, "suppressions=" + file].filter(Boolean).join(":");
    return { ...check, env: { ...check.env, TSAN_OPTIONS: flags } };
}

const completion = completionCheck();
test("the completion checker still reports a racing write outside ArcPointer", () => {
    const source = join(folder, "control.mojo");
    cpSync("test/programs/loops/control.mojo", source);
    const program = buildMojo(source, completion.flags);
    // The checker misses two writes at the same instant in about one of ten runs.
    let result = limited(program, ["race"], {}, completion);
    for (let round = 1; round < 10 && result.code === 0; round++) {
        result = limited(program, ["race"], {}, completion);
    }
    assert.notEqual(result.code, 0);
    assert.match(result.errors, /WARNING: ThreadSanitizer: data race/);
});

const builds = [{ name: "-O3", flags: ["-O3"] }, memoryCheck(), completion];
for (const file of readdirSync("test/runtime")
    .filter(name => name.endsWith(".mojo"))
    .sort()) {
    const platform = file === "scope.mojo" || file === "executor.mojo";
    const modes =
        platform || ["walk.mojo", "closing.mojo", "frame.mojo", "subscription.mojo"].includes(file)
            ? [{ name: "-O0", flags: ["-O0"] }, ...builds]
            : builds;
    const includes = platform
        ? [...options, "-I", join(import.meta.dirname, "../../../../libs/platform/mojo/src")]
        : options;
    for (const check of modes) {
        if (check.name === "thread" && !threaded.includes(file)) {
            continue;
        }
        test(file + " " + check.name, context => {
            const program = buildMojo(join(folder, file), [...includes, ...check.flags]);
            if (check.name === "-O3" && file === "values.mojo") {
                const tooLarge = limited(program, ["count-overflow"]);
                assert.notEqual(tooLarge.code, 0);
                assert.match(tooLarge.out, /ABORT: .*collection too large/);
            }
            const { code, out, errors } = limited(
                program,
                [],
                file === "claim.mojo" ? { timeout: 20_000, killSignal: "SIGKILL" } : {},
                check,
            );
            context.diagnostic(out.trim());
            assert.equal(code, 0, out + errors.slice(0, 4000));
        });
    }
}

for (const helper of ["lend", "lendmut", "objectof"]) {
    test(helper + " tracks a field through the last access", () => {
        const source = join(folder, "tracked-" + helper + ".mojo");
        const module = helper === "objectof" ? "object" : "place";
        const begin = [
            "from tsonic_runtime." + module + " import " + helper,
            "@fieldwise_init",
            "struct Owner(Movable):",
            "    var text: String",
            "def main():",
            '    var owner = Owner(String("field"))',
            "    var p = " + helper + "(owner.text)",
        ];
        const read = helper === "objectof" ? "    print(p == p)" : "    print(p[])";
        const transfer = "    var moved = owner^";
        const finish = "    print(moved.text)";
        writeFileSync(source, [...begin, read, transfer, finish, ""].join("\n"));
        buildMojo(source, options);
        writeFileSync(source, [...begin, transfer, read, finish, ""].join("\n"));
        assert.throws(
            () => buildMojo(source, options),
            /error: (?:use of uninitialized value 'owner'|value 'owner' cannot be consumed, because it is used later)/,
        );
    });
}

for (const [helper, imports, init, use] of [
    ["viewlist", "slice import viewlist", "List[String]()\n    owner.append(String(word))", "viewlist(owner)[0]"],
    ["viewarray", "slice import viewarray", "Array[String, 1](fill=String(word))", "viewarray(owner)[0]"],
    [
        "readview",
        "slice import viewlist, readview",
        "List[String]()\n    owner.append(String(word))",
        "readview(viewlist(owner))[0]",
    ],
    ["box", "block import Box", "Box(String(word))", "owner.at()"],
    ["inspectcell", "slots import Interior, inspectcell", "Interior(String(word))", "inspectcell(owner)[]"],
    ["accesscell", "slots import Interior, accesscell", "Interior(String(word))", "accesscell(owner)[]"],
    ["exclusivecell", "slots import Interior, exclusivecell", "Interior(String(word))", "exclusivecell(owner)[]"],
    ["known", "object import objectof, known", "String(word)", "known[String](objectof(owner))[]"],
    ["placeas", "place import placeas", "String(word)", "placeas[String](owner)"],
]) {
    test(helper + " keeps a heap text projection live until its last use", () => {
        const source = join(folder, "projection-" + helper + ".mojo");
        const word = "a projected string whose bytes live in a separately allocated block";
        const begin = [
            "from tsonic_runtime." + imports,
            "def main():",
            '    var word = String("' + word + '")',
            "    var owner = " + init,
            "    var text: StringSpan = " + use,
        ];
        const transfer = "    var moved = owner^";
        const read = "    print(text)";
        const finish = helper === "box" ? "    _ = moved^.take()" : "    _ = moved^";
        writeFileSync(source, [...begin, read, transfer, finish, ""].join("\n"));
        const result = limited(buildMojo(source, options), []);
        assert.equal(result.code, 0, result.errors);
        assert.equal(result.out, word + "\n");
        writeFileSync(source, [...begin, transfer, read, finish, ""].join("\n"));
        assert.throws(
            () => buildMojo(source, options),
            /error: (?:use of uninitialized value 'owner'|value 'owner' cannot be consumed, because it is used later)/,
        );
    });
}
