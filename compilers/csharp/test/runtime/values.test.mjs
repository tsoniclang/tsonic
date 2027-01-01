import test from "node:test";
import { run } from "./probe.mjs";

const probe = String.raw`#nullable enable
using System;
using System.Runtime.CompilerServices;
namespace Tsonic.Runtime;

sealed class Mutable : Exception
{
    public string Current = "a\ud800b\udc00c🌙";
    public int Reads;
    public override string Message { get { Reads++; return Current; } }
}

sealed class Missing(int kind) : Exception
{
    public int Reads;
    public override string Message
    {
        get
        {
            ++Reads;
            if (kind == 1) throw new InvalidOperationException();
            return kind == 0 ? null! : "";
        }
    }
}

class Probe
{
    [MethodImpl(MethodImplOptions.NoInlining)]
    static string Observe(string message)
    {
        var value = ErrorValue.Create(message);
        var e = value.Exception;
        var a = ErrorValue.Read(value);
        var copy = value;
        var b = ErrorValue.Read(copy);
        if (!ReferenceEquals(e, copy.Raise())) throw new Exception("lost error");
        if (a != message || b != a) throw new Exception("copied message");
        if (e.Message != message || !ReferenceEquals(e, StringBoundary.Snapshot(e))) throw new Exception("rethrow");
        return b;
    }

    static void Errors()
    {
        var original = StringBoundary.Import(new string('x', 1048575) + "🌙!");
        var saved = Observe(original);
        GC.Collect();
        GC.WaitForPendingFinalizers();
        if (!saved.EndsWith("🌙!")) throw new Exception("message lifetime");
        for (int i = 0; i < 3; ++i)
        {
            var missing = new Missing(i);
            try { throw missing; }
            catch (Exception error) when (Fault.Capture(error, out var snapshot))
            {
                string expected = i == 2 ? "" : nameof(Missing);
                if (snapshot.Message != expected || snapshot.InnerException != missing ||
                    !ReferenceEquals(snapshot, StringBoundary.Snapshot(snapshot)) || missing.Reads != 1)
                    throw new Exception("unavailable foreign message");
            }
        }
        var cause = new Mutable();
        try
        {
            try { throw cause; }
            finally { cause.Current = "later"; }
        }
        catch (Exception error) when (Fault.Capture(error, out var fault))
        {
            if (fault.Message != "a�b�c🌙" || cause.Reads != 1 || fault.InnerException != cause)
                throw new Exception("foreign snapshot");
        }
        const string site = "src/odd\\\"name.ts:11:14";
        var raised = Fault.At("bounds", site).AtThrow("other.ts:42:6");
        var stored = ErrorValue.Hold(raised);
        var moved = stored;
        if (moved.Export().Message != "bounds" || moved.Raise().Origin != site)
            throw new Exception("lost source origin");
    }

    static void Main()
    {
        Errors();
        string source = new string('x', 7);
        var one = StringBoundary.Import(source);
        if (!ReferenceEquals(source, one)) throw new Exception("input copied");
        foreach (var invalid in new string?[] { null, "\ud800", "x\udc00", "\ud800x" })
        {
            try { StringBoundary.Import(invalid); throw new Exception("invalid text admitted"); }
            catch (InvalidOperationException) { }
        }
        var other = StringBoundary.Import(new string('x', 7));
        var empty = string.Empty;
        if (empty != "" || empty != "" || one != other || !one.Equals(other) ||
            one == "xxxxxxx!" || one == "xxxxxxy" || empty == (string?)null)
            throw new Exception("visible text equality");
        object boxed = other;
        if (!one.Equals(boxed) || !one.Equals((object)"xxxxxxx") || one.GetHashCode() != other.GetHashCode())
            throw new Exception("equal ranges");
        if ("�" == "\ud800" || "🌙" != "🌙")
            throw new Exception("ordinal comparison");
    }
}`;

test("error retains its message and source origin", () => {
    run(["Fault.cs", "text/Message.cs", "storage/Managed.cs", "collections/Items.cs", "numbers/SmallFloat.cs"], probe);
});

test("128-bit integer boundaries survive conversion and interpolation", () => {
    run(
        [
            "Fault.cs",
            "text/Message.cs",
            "storage/Managed.cs",
            "collections/Items.cs",
            "numbers/SmallFloat.cs",
            "numbers/Number.cs",
            "text/Format.cs",
            "numbers/NumberText.cs",
        ],
        `using System;
namespace Tsonic.Runtime;
static class Messages { internal const string ZeroDivisor = "zero", ShiftRange = "shift", ConversionRange = "range"; }
static class Probe {
    static int Main() {
        const string lo = "-170141183460469231731687303715884105728";
        const string hi = "340282366920938463463374607431768211455";
        var low = Int128.MinValue;
        var high = UInt128.MaxValue;
        var mixed = string.Concat(StringFormat.Of(low), "/", StringFormat.Of(high));
        if (mixed != lo + "/" + hi || StringFormat.Of(high) != hi) { return 3; }
        var top = UInt128.One << 100;
        var midpoint = top + (UInt128.One << 76);
        if (SmallFloat.ToSingle(midpoint) != MathF.ScaleB(1, 100) ||
            SmallFloat.ToSingle(midpoint + 1) != MathF.BitIncrement(MathF.ScaleB(1, 100))) { return 5; }
        if (SmallFloat.ToDouble(top + (UInt128.One << 47) + 1) != Math.BitIncrement(Math.ScaleB(1, 100)) ||
            SmallFloat.ToDouble(low) != -Math.ScaleB(1, 127)) { return 6; }
        if (SmallFloat.ToBFloat(top + (UInt128.One << 92) + 1).Bits != 0x7181 ||
            !Half.IsNegativeInfinity(SmallFloat.ToHalf(low))) { return 7; }
        if (Number.Divide(low, (Int128)(-1), false) != low ||
            Number.Divide(low, (Int128)(-1), true) != 0) { return 8; }
        if (Number.WrappingPower(UInt128.One << 64, 2) != 0) { return 9; }
        if (Number.Right(low, 127, true) != 1 || Number.Left(UInt128.One, 127) != high / 2 + 1) { return 10; }
        try { Number.Left(low, 128); return 11; } catch (Fault) {}
        return 0;
    }
}`,
    );
});
