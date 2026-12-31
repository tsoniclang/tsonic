import assert from "node:assert/strict";
import test from "node:test";
import { adapter, caseEngine, runAll } from "../../support/adapter.mjs";
import { joined } from "../../support/build.mjs";

const load = file => import(new URL("../test/cases/" + file, import.meta.resolve("@tsonic/host/build")));
const { compiler } = await load("current.mjs");
const { readCases } = await load("read.mjs");
const { calledCases, everyOutput, part, runCalls } = await load("runner.mjs");
const api = await caseEngine();
const { selected, emit } = adapter(api);

for (const direct of [false, true]) {
    test(`the ${direct ? "direct" : "reflective"} client must exit successfully after the final answer`, () => {
        for (const status of [0, 7]) {
            const row = {
                id: 0,
                name: "exit status",
                calls: [{ call: "step" }, { call: "step" }, { call: "run", with: [status] }],
                output: {
                    runtime: [],
                    exports: [
                        {
                            name: "step",
                            owner: "Tsonic.Exports.Example.Probe",
                            executor: "global::CaseExecutor",
                            method: "step",
                        },
                        { name: "run", owner: "Tsonic.Exports.Example.Probe", executor: "", method: "run" },
                    ],
                    files: [
                        {
                            path: "generated/Exports.cs",
                            text: `namespace Tsonic.Exports.Example {
public static class Probe {
    private static global::CaseExecutor? previous;
    public static global::System.Threading.Tasks.Task<int> step(global::CaseExecutor caller) {
        bool again = previous != null;
        if (again && !global::System.Object.ReferenceEquals(previous, caller)) {
            throw new global::System.InvalidOperationException("executor changed between calls");
        }
        var result = new global::System.Threading.Tasks.TaskCompletionSource<int>();
        int owner = global::System.Environment.CurrentManagedThreadId;
        int closed = 0;
        int early = CaseFrames.registerFrame(() => throw new global::System.InvalidOperationException("stopped ticket polled"), () => { ++closed; }, true, caller);
        CaseFrames.stopFrame(early, caller);
        CaseFrames.stopFrame(early, caller);
        if (closed != 1) { throw new global::System.InvalidOperationException("early release count"); }
        int ticket = 0;
        bool waiting = false;
        int Poll() {
            if (ticket == 0 || global::System.Environment.CurrentManagedThreadId != owner) {
                throw new global::System.InvalidOperationException("poll during admission or on producer");
            }
            if (!waiting) {
                waiting = true;
                global::System.Threading.ThreadPool.QueueUserWorkItem(_ => CaseFrames.wakeFrame(ticket));
                return -1;
            }
            if (again) {
                CaseFrames.stopFrame(ticket, caller);
                if (closed != 1) { throw new global::System.InvalidOperationException("released inside poll"); }
                return 0;
            }
            return 1;
        }
        void End() {
            if (++closed != 2) { throw new global::System.InvalidOperationException("release count"); }
            CaseFrames.stopFrame(ticket, caller);
            CaseFrames.wakeFrame(ticket);
            previous = caller;
            result.SetResult(again ? 2 : 1);
        }
        ticket = CaseFrames.registerFrame(Poll, End, true, caller);
        return result.Task;
    }
    public static int run(int status) { global::System.Environment.ExitCode = status; return 11; }
}
}`,
                        },
                    ],
                },
            };
            const result = joined([row], () => {}, direct).get(row.id);
            assert.deepEqual(result.answers, [{ gives: 1 }, { gives: 2 }, { gives: 11 }]);
            if (status === 0) {
                assert.equal(result.error, undefined);
            } else {
                assert.match(result.error, /C0: exit 7/);
            }
        }
    });
}

// The fixture contains one routine. Its pending return must reach one
// finalizer even if the finalizer replaces that return.
function checkDestinations(code) {
    const labels = new Set();
    for (const [, name] of code.matchAll(/^\s*(L\d+):/gm)) {
        assert.ok(!labels.has(name), "Duplicate " + name);
        labels.add(name);
    }
    const jumps = [...code.matchAll(/\bgoto (L\d+);/g)];
    assert.ok(jumps.length > 0, "Expected a finalizer jump");
    for (const [, name] of jumps) {
        assert.ok(labels.has(name), "Missing " + name);
    }
}

test("a pending return jumps to a unique finalizer label", async () => {
    assert.throws(() => checkDestinations("goto L0;\nL0: ;\nL0: ;"), /Duplicate L0/);
    assert.throws(() => checkDestinations("goto L1;\nL0: ;"), /Missing L1/);
    const { found } = await load("comparison/judge.mjs");
    const name = "failure/releases/order:result-evaluated-before-finalizer-return-1";
    const row = (await readCases()).find(item => item.name === name);
    assert.ok(row, name);
    const tool = compiler(api, emit);
    const { project, program, differences } = found(tool, row.content);
    assert.deepEqual(differences, []);
    const output = await tool.emit(project, [{ call: "f" }], program);
    assert.equal(output.failed, undefined);
    const file = output.files.find(item => item.path === "generated/M0.cs");
    assert.ok(file);
    checkDestinations(file.text);
});

test("the published C# entries answer every shared call", async context => {
    const every = await calledCases();
    const cases = part(every);
    const { ran, wrong } = await runCalls(compiler(api, emit), cases, { runAll });
    const calls = cases.reduce((sum, row) => sum + row.content.calls.length, 0);
    context.diagnostic(JSON.stringify({ programs: cases.length, ran, calls, wrong: wrong.length }));
    assert.deepEqual(wrong, []);
    assert.equal(ran, cases.length);
    assert.ok(ran > 0);
    const { checkForms } = await load("evidence/check.mjs");
    context.diagnostic(checkForms(every));
});

test("the SDK builds the original uncalled libraries including complete module projects", async context => {
    const { found } = await load("comparison/judge.mjs");
    const tool = compiler(api, emit);
    const rows = [];
    const required = new Map([
        ["code/requests:a-member-that-a-source-uses", "S.get"],
        ["concurrency/inputs/boundaries:a-construction-with-another-number", "B.new"],
        ["concurrency/inputs/boundaries:a-construction-in-parentheses-with-another-number", "B.new"],
        ["concurrency/inputs/boundaries:a-method-with-another-number", "A.new"],
        ["concurrency/inputs/boundaries:a-method-in-parentheses-with-another-number", "A.new"],
        ["concurrency/threads/suspension:function-across-await-4", "local"],
        ["concurrency/threads/suspension:function-across-await-5", "local"],
        ["functions/remaining/declared:a-function", "join"],
        ["functions/remaining/declared:a-class", "Log.new"],
        ["functions/remaining/declared:as-a-value", "join"],
        ["modules/descriptions/libraries:external-operation-beside-function", "read"],
    ]);
    let reported = 0;
    let modules = 0;
    for (const { name, content } of await readCases()) {
        if (!content.library || content.calls !== undefined || !content.accepted?.length) {
            continue;
        }
        const { program, differences } = found(tool, content);
        assert.deepEqual(differences, [], name);
        const entries = api.programEntries(program.program);
        assert.deepEqual(
            entries.map(row => row.name),
            content.accepted,
            name,
        );
        const { project, diagnostic } = selected(program, [...entries.keys()]);
        const missing = required.get(name);
        if (missing === undefined) {
            assert.equal(diagnostic, null, name);
            rows.push({ name, calls: [], output: project });
        } else {
            assert.equal(project, null, name);
            assert.equal(diagnostic?.code, "CSHARP_LINK", name);
            const matches = api.externals(program.program).filter(site => {
                const owner = site.declaringClass === null ? "" : site.declaringClass + ".";
                return owner + (site.constructs ? "new" : site.name) === missing;
            });
            assert.equal(matches.length, 1, name + " " + missing);
            assert.equal(diagnostic.message, `No supplier for ${matches[0].id}. Add a matching supplier.`, name);
            required.delete(name);
            ++reported;
        }
        if (content.modules) {
            ++modules;
        }
    }
    runAll(rows);
    context.diagnostic(JSON.stringify({ compiled: rows.length, modules, reported }));
    assert.deepEqual([...required.keys()], []);
    assert.ok(modules > 0);
});

test("two common modules from different packages keep both public main entries in root order", async () => {
    const { found } = await load("comparison/judge.mjs");
    const { name, content } = (await readCases()).find(
        row => row.name === "modules/descriptions/libraries:root-order-not-declaration-order-1",
    );
    const { program, differences } = found(compiler(api, emit), content);
    assert.deepEqual(differences, []);
    const modules = api.programModules(program.program),
        entries = api.programEntries(program.program);
    const positions = content.roots
        .slice(0, 2)
        .map(([instance, module]) =>
            entries.findIndex(({ root }) => modules[root].instance === instance && modules[root].module === module),
        );
    const { project, diagnostic } = selected(program, positions, false);
    assert.equal(diagnostic, null);
    const exports = project.exports;
    assert.deepEqual(
        exports.map(row => [row.instance, row.module, row.name]),
        [
            ["beta", "common", "main"],
            ["alpha", "common", "main"],
        ],
    );
    assert.notEqual(exports[0].owner, exports[1].owner);
    const calls = exports.map(row => ({ call: row.name, instance: row.instance }));
    assert.deepEqual(runAll([{ name, calls, output: project }]), [[{ gives: "ok" }, { gives: true }]]);
});

test("the SDK compiles all additional shared roots as internal functions", async context => {
    const rows = [];
    const failures = [];
    const uncalled = new Set();
    for (const row of part(await readCases())) {
        const { wrong } = await everyOutput(api, [row], {
            emit(program, positions) {
                // A declaration-only case or open generic can have no closed roots.
                // A case with a requested call must still supply an entry.
                if (!positions.length) {
                    assert.equal(row.content.calls?.length ?? 0, 0, row.name);
                    if (row.content.accepted !== true) {
                        assert.deepEqual(row.content.accepted, [], row.name);
                    }
                    return null;
                }
                return selected(program, positions);
            },
            // Overloads share a public name. The SDK must still compile every
            // closed instance, so let the shared runner select each one by id.
            single: output =>
                output === null ||
                (output.diagnostic?.code === "CSHARP_EXPORT" &&
                    output.diagnostic.message.startsWith("Repeated at entry ")),
            check({ project, diagnostic }) {
                if (diagnostic !== null) {
                    return diagnostic.code + " " + diagnostic.message;
                }
                rows.push({ name: row.name, calls: [], output: project });
                if (row.content.calls === undefined) {
                    uncalled.add(row.name);
                }
                return null;
            },
        });
        failures.push(...wrong);
    }
    assert.ok(rows.length > 0);
    runAll(rows);
    assert.deepEqual(failures, []);
    context.diagnostic(JSON.stringify({ projects: rows.length, uncalled: uncalled.size }));
    assert.ok(uncalled.size > 0);
});

// The normal call runner selects only the entry points it invokes.
// Select the other public entries too and compile them alongside their callers.
test("public projections are emitted even when the client calls only their wrappers", async () => {
    const { found } = await load("comparison/judge.mjs");
    const { compareCalls } = await load("comparison/compare.mjs");
    const publicCompiler = compiler(api, emit);
    const remaining = new Set([
        "public-scalar-origin-in-returned-view",
        "owned-receiver-through-interface",
        "public-function-input",
        "public-text-borrow",
        "public-unicode-field",
        "public-async-change-before-wait",
    ]);
    const rows = [];
    for (const { name, content } of await calledCases()) {
        if (!remaining.has(content.name)) {
            continue;
        }
        remaining.delete(content.name);
        const { project, program, differences } = found(publicCompiler, content);
        assert.deepEqual(differences, [], name);
        const requested = content.accepted.map(call => ({ call }));
        const output = await publicCompiler.emit(project, requested, program);
        assert.equal(output.failed, undefined, name + " " + output.failed);
        const entries = output.exports ?? output.manifest.exports;
        assert.deepEqual(entries.map(e => e.name).sort(), [...content.accepted].sort(), name);
        rows.push({ name, calls: content.calls, output });
    }
    assert.deepEqual([...remaining], []);
    const answers = await runAll(rows);
    assert.equal(answers.length, rows.length);
    rows.forEach((row, i) => assert.deepEqual(compareCalls(row.calls, answers[i]), [], row.name));
});

test("a reached kernel is refused before CLR signatures or suppliers", async () => {
    const { found } = await load("comparison/judge.mjs");
    const { content } = (await readCases()).find(row => row.name === "modules/kernels/calls:two-arrows");
    const modules = content.modules.map(row =>
        row.module === "entry.ts" ? { ...row, text: row.text + "\nexport function cpu(): int32 { return 23; }" } : row,
    );
    const { program, differences } = found(compiler(api, emit), { ...content, modules });
    assert.deepEqual(differences, []);
    const names = api.programEntries(program.program).map(entry => entry.name);
    const start = modules.find(row => row.module === "entry.ts").text.indexOf("each(i");
    for (const internal of [false, true]) {
        const host = selected(program, [names.indexOf("cpu")], internal);
        assert.equal(host.diagnostic, null);
        assert.ok(host.project);
        const { diagnostic, project } = selected(program, [names.indexOf("run")], internal);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "CSHARP_LINK");
        assert.equal(diagnostic.site.source, "entry.ts");
        assert.equal(diagnostic.site.instance, "app");
        assert.equal(diagnostic.site.start, start);
        assert.equal(diagnostic.message, "C# does not support GPU kernel launches. Use Mojo for GPU execution.");
    }
});

test("mutable lists with cleanup stay inside the original Tsonic call", async () => {
    const { found } = await load("comparison/judge.mjs");
    const { compareCalls } = await load("comparison/compare.mjs");
    const { name, content } = (await calledCases()).find(
        row => row.name === "arrays/element-lifetimes:cleared-only-use",
    );
    const { program, project, differences } = found(compiler(api, emit), content);
    assert.deepEqual(differences, []);
    assert.deepEqual(
        api.programEntries(program.program).map(row => row.name),
        ["run"],
    );
    const output = await compiler(api, emit).emit(project, content.calls, program);
    assert.equal(output.failed, undefined);
    assert.deepEqual(
        output.exports.map(row => row.name),
        ["run"],
    );
    const [answers] = runAll([{ name, calls: content.calls, output }]);
    assert.deepEqual(compareCalls(content.calls, answers), []);
});

test("the adapter preserves requested names and repetitions for shared selection", async () => {
    const { projectOf } = await load("read.mjs");
    const project = projectOf({ library: true, source: "export function run(): int32 { return 7; }" });
    const { program } = compiler(api, emit).prepare(project);
    const [{ root }] = api.programEntries(program.program);
    assert.match(emit(program, root, ["run", "absent"]).failed, /CSHARP_EXPORT Missing at entry 1/);
    assert.match(emit(program, root, ["run", "run"]).failed, /CSHARP_EXPORT Repeated at entry 1/);
});

test("a transient returned place takes the store directly", async () => {
    const { found } = await load("comparison/judge.mjs");
    const target = "loans/origins/loan-sources:mutable-borrow-needs-place-that-10";
    const { content } = (await calledCases()).find(row => row.name === target);
    const backend = compiler(api, emit);
    const { project, program, differences } = found(backend, content);
    assert.deepEqual(differences, []);
    const output = await backend.emit(project, content.calls, program);
    assert.equal(output.failed, undefined);
    const text = output.files.map(file => file.text).join("\n");
    assert.doesNotMatch(text, /Unsafe\.NullRef/);
    assert.match(text, /static ref int at\(ref P \w+\)/);
    assert.match(text, /return ref \w+\.v;/);
    assert.match(text, /ref int \w+ = ref M0\.at\(ref \w+\);/);
    assert.doesNotMatch(text, /\b(?:Cell|Loan)</);
});

test("clients sharing a runtime resolve the same local fault number in their own tables", () => {
    const rows = [21, 42].map(line => ({
        name: "fault in client " + line,
        calls: [{ call: "run" }],
        output: {
            exports: [{ name: "run", owner: "Tsonic.Exports.Example.Probe", executor: "", method: "Run" }],
            runtime: ["Fault.cs", "text/Text.cs", "text/Boundary.cs"],
            files: [
                {
                    path: "generated/M0.cs",
                    text: `namespace Tsonic.Generated;
internal static class M0 {
    private static class C0 { }
    internal const uint SiteBase = 0U;
    internal const uint SiteCount = 1U;
    internal static Fault.Site CheckSite(uint id) => id == SiteBase ? new(3, 1, "probe.ts", ${line}, 1)
        : throw new global::System.InvalidOperationException();
    internal static int Fail() => (int)Fault.At(SiteBase + 0U, "test").Origin!.Value.Line;
}`,
                },
                {
                    path: "generated/Exports.cs",
                    text: `using Encoded_Program = global::Tsonic.Generated;
namespace Tsonic.Exports.Example {
public static class Probe { public static int Run() => Encoded_Program.M0.Fail(); }
}`,
                },
            ],
        },
    }));
    assert.deepEqual(runAll(rows), [[{ gives: 21 }], [{ gives: 42 }]]);
});
