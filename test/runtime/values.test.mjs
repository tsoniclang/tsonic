import test from "node:test";
import { run } from "./probe.mjs";

const probe = String.raw`#nullable enable
using System;
using System.Runtime.CompilerServices;
namespace Tsonic.Generated;

internal partial struct Text
{
    internal unsafe readonly nint Address => (nint)Data;
    internal unsafe readonly bool Unique => TextBlock.Unique(block);
}

sealed class Mutable : Exception
{
    public string Current = "a\ud800b\udc00c🌙";
    public int Reads;
    public override string Message { get { Reads++; return Current; } }
}

class Probe
{
    [MethodImpl(MethodImplOptions.NoInlining)]
    static Text Observe(Text message)
    {
        var value = ErrorValue.Create(message.Copy());
        var e = value.Exception;
        var a = ErrorValue.Read(value);
        var copy = value.Copy();
        value.End();
        var b = ErrorValue.Read(copy);
        if (!ReferenceEquals(e, copy.Raise())) throw new Exception("lost error");
        if (a.Address != message.Address || b.Address != a.Address) throw new Exception("copied message");
        if (e.Message != Text.Export(message) || !ReferenceEquals(e, Text.Snapshot(e))) throw new Exception("rethrow");
        a.End();
        return b;
    }

    static void Errors()
    {
        var original = Text.Import(new string('x', 1048575) + "🌙!");
        var saved = Observe(original);
        original.End();
        GC.Collect();
        GC.WaitForPendingFinalizers();
        if (!saved.Unique || !Text.Export(saved).EndsWith("🌙!")) throw new Exception("message lifetime");
        saved.End();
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
        var site = new Fault.Site(1, 7, "source.ts", 11, 14);
        var raised = Fault.At(site, "bounds");
        var stored = ErrorValue.Hold(raised);
        var moved = stored.Take();
        stored.End();
        if (moved.Export().Message != "bounds" || moved.Raise().Origin != site)
            throw new Exception("lost source origin");
    }

    static void Payload()
    {
        var value = Text.Import("one🌙");
        var original = value.Address;
        var box = Managed.WrapText(value.Take());
        var next = box.Copy();
        box.End();
        var taken = next.Take();
        var text = Managed.AsText(taken)!.Value;
        if (text.Address != original || text.Unique || taken.Value is not "one🌙") throw new Exception("text tag");
        taken.End();
        if (!text.Unique || Text.Export(text) != "one🌙") throw new Exception("text lifetime");
        text.End();
        var foreign = new object();
        box = Managed.Wrap(foreign);
        next = box.Copy();
        if (!box.Same(next) || Managed.AsTruth(box) != null) throw new Exception("identity");
        box.Set(Managed.Wrap((object)"hi"));
        if (next.Value != foreign || Managed.AsText(box) is not Text hi) throw new Exception("boundary");
        hi.End();
        next.End();
        box.End();
        Managed? absent = Managed.Wrap(null);
        if (!absent.HasValue || !Managed.IsAbsent(absent.Value) || Managed.Optional(null).HasValue)
            throw new Exception("inner absence");
    }

    static void Numbers()
    {
        if (Managed.AsTruth(Managed.Wrap(false)) != false || Managed.AsNumber<int>(Managed.Wrap(true)) != null)
            throw new Exception("truth");
        if (Managed.AsNumber<double>(Managed.Wrap(3)) != 3 || Managed.AsNumber<int>(Managed.Wrap(3.0)) != 3 ||
            Managed.AsNumber<int>(Managed.Wrap(1.5)) != null || Managed.AsNumber<uint>(Managed.Wrap(-1)) != null ||
            Managed.AsNumber<double>(Managed.Wrap(9007199254740993L)) != null ||
            Managed.AsNumber<double>(Managed.Wrap(ulong.MaxValue)) != null ||
            Managed.AsNumber<ulong>(Managed.Wrap(ulong.MaxValue)) != ulong.MaxValue)
            throw new Exception("exact conversion");
        if (Managed.AsNumber<int>(Managed.Wrap(-0.0)) != null ||
            !float.IsNegative(Managed.AsNumber<float>(Managed.Wrap(-0.0))!.Value) ||
            !Half.IsNaN(Managed.AsNumber<Half>(Managed.Wrap(float.NaN))!.Value) ||
            Managed.AsNumber<long>(Managed.Wrap(double.PositiveInfinity)) != null ||
            Managed.AsBrain(Managed.Wrap(257)) != null ||
            Managed.AsNumber<int>(Managed.Wrap(new BFloat(0x3f80))) != 1)
            throw new Exception("float domain");
        foreach (object n in new object[] { (sbyte)-1, (byte)1, (short)-2, (ushort)2, 3, 4U, 5L,
                    6UL, (Half)7, new BFloat(0x4000), 8f, 9d, true })
            if (!n.Equals(Managed.Wrap(n).Value)) throw new Exception("changed numeric domain");
    }

    static void Main() { Errors(); Payload(); Numbers(); }
}`;

test("error and Unknown retain a text range and project only the tagged domain", () => {
    run(["Fault.cs", "text/Message.cs", "storage/Managed.cs", "storage/Root.cs",
        "collections/Items.cs", "numbers/SmallFloat.cs"], probe);
});

test("the public ref fixture survives reentry and compaction with a fixed unmanaged address", async () => {
    const { provider, client } = await import("../support/locations.mjs");
    run([], `#nullable enable
using System;
${provider}
static unsafe class Api {
    public static void plain(ref int n) { locations.Events.pause(); n++; }
    public static void closure(ref int n) {
        fixed (int* p = &n) {
            nint cell = (nint)p;
            void Add() { ++*(int*)cell; }
            locations.Events.pause();
            Add();
        }
    }
    private struct Cell { public int* n; public void Add() { (*n)++; } }
    public static void field(ref int n) {
        fixed (int* p = &n) {
            var cell = new Cell { n = p };
            locations.Events.pause();
            cell.Add();
        }
    }
    public static void cleanup(ref int n) {
        fixed (int* p = &n) {
            try { throw new Exception("mark"); }
            finally { locations.Events.pause(); (*p)++; }
        }
    }
    public static int read(int n) { locations.Events.pause(); return n; }
}
${client}`);
});
