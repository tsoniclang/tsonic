import { mkdirSync, mkdtempSync, copyFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const files = [
    "Fault", "numbers/SmallFloat", "text/Text", "text/Boundary", "sharing/Uncaught",
    "storage/Managed", "storage/Endpoint", "storage/Loan", "storage/Capacity",
    "collections/Items", "collections/List", "collections/Fixed", "collections/Slice",
    ...["Alarm","Closed","Events","Registration","Readiness","Slots","Loop","Wait",
        "Outcome","Task","Background"].map(name => "async/" + name)
];

test("one wait preserves independent generations and handles posts during sleep", () => {
    const cwd = mkdtempSync(join(tmpdir(), "csharp readiness "));
    mkdirSync(join(cwd,"runtime"));
    for (const file of files) copyFileSync("src/runtime/" + file + ".cs",
        join(cwd,"runtime",file.replace("/", "_") + ".cs"));
    writeFileSync(join(cwd,"Wait.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup><TargetFramework>net11.0</TargetFramework><OutputType>Exe</OutputType></PropertyGroup>
</Project>`);
    writeFileSync(join(cwd,"Program.cs"), probe);
    execFileSync("dotnet",["run","--disable-build-servers","--project","Wait.csproj"],{
        cwd, timeout:35000, stdio:"inherit"
    });
});

const probe = `#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Generated;

internal static class Messages { internal const string Bounds = "bounds", Order = "order"; }
internal static partial class M0 {
    internal static Fault.Site CheckSite(uint id) => throw new Exception();
}
internal sealed class Probe : DescriptorWait {
    private ulong read, write;
    private bool corrupt;
    private int opens, wakes, closes;
    private readonly ManualResetEventSlim entered = new();
    private readonly AutoResetEvent notified = new(false);
    private Func<ulong[]> response = () => throw new Exception("unexpected wait");
    private DescriptorWait Open() { ++opens; return this; }
    public void Dispose() { ++closes; }
    public void Change(int fd, ulong r, ulong w) {
        if (fd != 1) throw new Exception("wrong fd");
        if (corrupt) throw new Fault("change failed");
        read = r;
        write = w;
    }
    public ListBlock<ulong, PlainItems<ulong>> Sleep(int ms) =>
        ListBlock<ulong, PlainItems<ulong>>.Adopt(response());
    public void Wake() { ++wakes; notified.Set(); }

    private void CheckBoth(Events events, LocalEndpoint endpoint) {
        var old = events.Ready(endpoint, false, Open);
        ulong stale = read;
        var next = events.Ready(endpoint, false, Open);
        old.End();
        var other = events.Ready(endpoint, true, Open);
        ulong r = read, w = write;
        if (r == 0 || w == 0 || stale == r || w == r) throw new Exception("generation");
        int calls = 0;
        response = () => ++calls == 1 ? [stale] : [w, r, r];
        next.Join();
        other.Join();
        if (calls != 2 || read != 0 || write != 0) throw new Exception("missed batch");
    }

    private void CheckWake(Events events, LocalEndpoint endpoint) {
        var pending = events.Ready(endpoint, false, Open);
        response = () => {
            entered.Set();
            if (!notified.WaitOne(3000)) throw new Exception("lost wake");
            return [0];
        };
        var worker = Task.Run(() => {
            if (!entered.Wait(3000)) throw new Exception("never slept");
            endpoint.Close();
        });
        try { pending.Join(); throw new Exception("close ignored"); }
        catch (Fault error) when (error.Message == "Endpoint is closed") {}
        worker.GetAwaiter().GetResult();
        if (wakes != 1 || read != 0) throw new Exception("close did not remove");
    }

    private void CheckFailure(Events events) {
        var endpoint = (LocalEndpoint)LocalEndpoint.Standard(1).Value!;
        var a = events.Ready(endpoint, false, Open);
        corrupt = true;
        var b = events.Ready(endpoint, true, Open);
        try { b.Join(); throw new Exception("failed change succeeded"); }
        catch (Fault error) when (error.Message == "change failed") {}
        try { a.Join(); throw new Exception("sibling missed failure"); }
        catch (Fault error) when (error.Message == "change failed") {}
        if (closes != 1) throw new Exception("set still open");
        endpoint.Close();
    }

    private void Run() {
        var events = Loop.Current.Events;
        var endpoint = (LocalEndpoint)LocalEndpoint.Standard(1).Value!;
        CheckBoth(events, endpoint);
        CheckWake(events, endpoint);
        CheckFailure(events);
    }

    public static void Main() {
        var probe = new Probe();
        Loop.Run(probe.Run);
        if (probe.opens != 1 || probe.closes != 1) throw new Exception("set lifetime");
    }
}`;
