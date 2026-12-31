import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../../support/temporary.mjs";
import { basename, dirname, join } from "node:path";
import test from "node:test";
import { engine } from "../../support/adapter.mjs";
import { application } from "../../support/project.mjs";

const api = await engine();
const provider = (input, owner) => `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Tsonic.Generated;
using global::Tsonic.Runtime;

sealed class TicketSource : IDisposable, IEnumerator<int>
{
    static int count;
    static string scenario = "";
    static readonly TaskCompletionSource pending = new();
    static void Log(string step) => Console.Write(step + " ");
    public static (Action, Action) handles() => (static () => {}, static () => {});
    public static bool more() { Log("more"); return count++ == 0; }
    public static void check() { Log("check"); if (scenario == "fail") throw new Exception("check_error"); }
    public static Task tick() { Log("tick"); return scenario == "close" ? pending.Task : Task.CompletedTask; }
    public static void record() => Log("record");
    public static IEnumerator<int> endTicket() { Log("endTicket"); return new TicketSource(true); }
    private readonly bool hook;
    private TicketSource(bool hook) => this.hook = hook;
    public void Dispose()
    {
        Log(hook ? "hook" : "end");
        if (hook) throw new Fault("end_error");
    }
    public int Current => throw new InvalidOperationException();
    object System.Collections.IEnumerator.Current => Current;
    public bool MoveNext() => throw new InvalidOperationException();
    public void Reset() => throw new InvalidOperationException();

    public static void Main()
    {
        foreach (var choice in new[] { "success", "fail", "close" })
        {
            count = 0;
            scenario = choice;
            var ticket = Foreign.Create(new TicketSource(false));
            using var executor = new System.Threading.CancellationTokenSource();
            var job = ${owner}.run(executor, ${input});
            try
            {
                if (choice == "close") { Log("close"); job.End(); }
                else
                {
                    var wait = job.Wait(new Execution<Unit, PlainItems<Unit>>());
                    if (!wait.IsCompleted) { throw new Exception("unexpected suspension"); }
                    wait.GetResult();
                }
                Console.WriteLine("ok");
            }
            catch (Fault failure) { Console.WriteLine(failure.Message); }
        }
    }
}
`;

function execute(assembly, input) {
    const { program } = assembly;
    const options = api.createOptions();
    api.supplySourceClass(options, "Executor", "System.Threading.CancellationTokenSource");
    options.identity = "case";
    options.internalOnly = true;
    api.selectEntry(options, 0);
    for (const { id } of api.externals(program)) {
        api.supplySerialSource(program, options, id, "TicketSource", id);
    }
    const { project, diagnostic } = api.emitCSharp(assembly, options);
    assert.equal(diagnostic, null);
    const cwd = temporaryDirectory("csharp-ticket-");
    application(cwd);
    for (const { path, text } of project.files) {
        mkdirSync(dirname(join(cwd, path)), { recursive: true });
        writeFileSync(join(cwd, path), text);
    }
    for (const path of project.runtime) {
        copyFileSync(join("runtime", path), join(cwd, basename(path)));
    }
    const unit = project.files.find(file => /internal static [^\n]+ run\(/.test(file.text));
    const owner = unit.text.match(/internal static class (@?\w+)/)[1];
    writeFileSync(join(cwd, "TicketSource.cs"), provider(input, owner));
    const run = args => execFileSync("dotnet", args, { cwd, encoding: "utf8", timeout: 60000 });
    run(["build", "Example.csproj", "--nologo", "-m:1", "--disable-build-servers", "-clp:ErrorsOnly"]);
    return run(["bin/Debug/net11.0/Example.dll"]).trim().split(/\r?\n/);
}

test("missing or duplicate CLR executor declarations fail at the binding boundary", () => {
    const assembly = api.ticketAssembly();
    const { program } = assembly;
    const options = api.createOptions();
    options.internalOnly = true;
    api.selectEntry(options, 0);
    for (const { id } of api.externals(program)) {
        api.supplySerialSource(program, options, id, "TicketSource", id);
    }
    const { project, diagnostic } = api.emitCSharp(assembly, options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "CSHARP_LINK");
    assert.match(diagnostic.message, /executor/);
    assert.equal(diagnostic.site.instance, "ticket");
    const next = api.createOptions();
    api.supplySourceClass(next, "Executor", "Test.First");
    assert.throws(() => api.supplySourceClass(next, "Executor", "Test.Second"), /Invalid source class binding/);
});

test("binding tick precedes public Ticket layout and gives the remedy at the first use", () => {
    const assembly = api.ticketAssembly();
    const { program } = assembly;
    for (const internalOnly of [false, true]) {
        for (const count of [0, 1, 2]) {
            const options = api.createOptions();
            api.supplySourceClass(options, "Executor", "System.Threading.CancellationTokenSource");
            options.internalOnly = internalOnly;
            api.selectEntry(options, 0);
            for (const { id } of api.externals(program)) {
                for (let i = 0; i < (id === "tick" ? count : 1); ++i) {
                    api.supplySerialSource(program, options, id, "TicketSource" + i, id);
                }
            }
            const { project, diagnostic } = api.emitCSharp(assembly, options);
            if (count !== 1) {
                assert.equal(project, null);
                assert.equal(diagnostic.code, "CSHARP_LINK");
                assert.deepEqual(diagnostic.site, { instance: "ticket", source: "run", start: 400, end: 401 });
                assert.match(
                    diagnostic.message,
                    count === 0
                        ? /No supplier for tick\. Add a matching supplier\./
                        : /Multiple suppliers for tick\. Remove duplicate suppliers\./,
                );
            } else if (internalOnly) {
                assert.equal(diagnostic, null);
                assert.ok(project);
            } else {
                assert.equal(project, null);
                assert.equal(diagnostic.code, "CSHARP_EXPORT");
                assert.match(diagnostic.message, /parameter ticket \(Ticket\)/);
            }
        }
    }
});

test("checked Ticket keeps the pending route through finally and ends the owner once", () => {
    assert.deepEqual(execute(api.ticketAssembly(), "ticket"), [
        "more check tick more record end ok",
        "more check record end check_error",
        "more check tick close record end ok",
    ]);
    assert.deepEqual(execute(api.failingTicketAssembly(), "new HeldTicket { ticket = ticket }"), [
        "more check tick more record endTicket hook end end_error",
        "more check record endTicket hook end end_error",
        "more check tick close record endTicket hook end end_error",
    ]);
});
