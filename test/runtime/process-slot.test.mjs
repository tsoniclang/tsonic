import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("process storage publishes after success and copies once per competing caller", () => {
    const cwd = mkdtempSync(join(tmpdir(), "process storage "));
    copyFileSync("src/runtime/sharing/ProcessSlot.cs", join(cwd, "ProcessSlot.cs"));
    copyFileSync("src/runtime/collections/Items.cs", join(cwd, "Items.cs"));
    writeFileSync(join(cwd, "Process.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup><TargetFramework>net11.0</TargetFramework><OutputType>Exe</OutputType></PropertyGroup>
</Project>`);
    writeFileSync(join(cwd, "Program.cs"), probe);
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Process.csproj"],
        {cwd, timeout: 30000, stdio: "inherit"});
});

const probe = `#nullable enable
using System;
using System.Threading;
namespace Tsonic.Generated;

internal sealed class Fault(string message) : Exception(message) {}
internal readonly struct Copies : Items<int>
{
    internal static int Count;
    public static bool Releases => true;
    public static int Copy(int n) { Interlocked.Increment(ref Count); return n; }
    public static void End(ref int n) => throw new Exception("retired process owner");
}
internal static class Probe
{
    private static readonly ProcessSlot<int, Copies> Cell = new();
    private static int creations;
    private static int Make() { Interlocked.Increment(ref creations); return 42; }
    public static void Main()
    {
        using var entered = new ManualResetEventSlim();
        using var resume = new ManualResetEventSlim();
        using var waiting = new CountdownEvent(8);
        var first = new Thread(() => {
            try {
                Cell.Get(() => {
                    entered.Set();
                    resume.Wait();
                    throw new Fault("retry");
                });
                throw new Exception("lost failure");
            } catch (Fault error) when (error.Message == "retry") {}
        });
        first.Start();
        entered.Wait();
        var threads = new Thread[8];
        for (int i = 0; i < threads.Length; i++)
        {
            threads[i] = new Thread(() => {
                waiting.Signal();
                if (Cell.Get(Make) != 42) throw new Exception("partial publication");
            });
            threads[i].Start();
        }
        waiting.Wait();
        resume.Set();
        first.Join();
        foreach (var thread in threads) thread.Join();
        if (Cell.Get(Make) != 42 || Copies.Count != 9 || creations != 1) throw new Exception("wrong lifetime");
    }
}`;
