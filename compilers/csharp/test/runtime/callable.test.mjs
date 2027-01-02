import test from "node:test";
import { run, tasks } from "./probe.mjs";

// The class that the compiler writes around a function that runs once, as Entry7(Transfer.Take(ref body), true).
const source = `
using System;
using Tsonic.Runtime;

internal sealed class Body(int[] ends, bool fails) : Function<Unit>
{
    internal override bool Releases => true;
    internal override Unit Invoke()
    {
        try { if (fails) throw new InvalidOperationException("body"); }
        finally { ends[0]++; }
        return default;
    }
    public override void Step(ref Pending pending) { ends[0]++; pending.Pop(); }
}
internal abstract class Function<U> : Callable { internal abstract U Invoke(); }
internal sealed class Entry(Function<Unit> value, bool owns) : FunctionOwner<Function<Unit>>(value, owns)
{
    internal void Invoke()
    {
        Enter();
        try { global::Tsonic.Runtime.Transfer.Take(ref target).Invoke(); }
        finally { Leave(); }
    }
}
static class Probe
{
    private static void Bridge(Function<Unit> body, Action<Action> native)
    {
        try
        {
            using var entry = new Entry(Transfer.Take(ref body), true);
            native(entry.Invoke);
        }
        finally { Callable.End(ref body); }
    }
    private static void Check(int[] ends, string name)
    {
        if (ends[0] != 1) throw new Exception(name + " ended " + ends[0]);
    }
    static void Main()
    {
        int[] unused = [0], called = [0], failed = [0], rejected = [0];
        Bridge(new Body(unused, false), call => { });
        Check(unused, "a function without a call");
        Bridge(new Body(called, false), call => call());
        Check(called, "a function with one call");
        var caught = false;
        try { Bridge(new Body(failed, true), call => call()); }
        catch (InvalidOperationException) { caught = true; }
        if (!caught) throw new Exception("lost the failure");
        Check(failed, "a function that fails");
        caught = false;
        try { Bridge(new Body(rejected, false), call => throw new InvalidOperationException("native")); }
        catch (InvalidOperationException) { caught = true; }
        if (!caught) throw new Exception("lost the failure of the native call");
        Check(rejected, "a function that the native call rejects");
    }
}
`;

test("a function that runs once behind a delegate ends exactly once", () => {
    run(tasks, source);
});
