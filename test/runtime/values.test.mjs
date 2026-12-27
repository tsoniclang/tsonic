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
        for (int i = 0; i < 3; ++i)
        {
            var missing = new Missing(i);
            try { throw missing; }
            catch (Exception error) when (Fault.Capture(error, out var snapshot))
            {
                string expected = i == 2 ? "" : nameof(Missing);
                if (snapshot.Message != expected || snapshot.InnerException != missing ||
                    !ReferenceEquals(snapshot, Text.Snapshot(snapshot)) || missing.Reads != 1)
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
        var site = new Fault.Site(1, 7, "source.ts", 11, 14);
        var raised = Fault.At(7, "bounds");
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

// Part 19. Compare execution separately from the shared grammar checks.
function searches(seed) {
    const pick = items => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return items[(seed >>> 8) % items.length];
    };
    const atoms = ["a", "b", "😀", ".", "[ab]", "[^K]", "\\d", "\\p{Letter}", "(a|b)", "(?:b|😀)"];
    const suffix = ["", "?", "+", "*?", "{1,3}"];
    const rows = [
        ["^(a?){2}b$", "b", ""], ["(a(b)?)+", "aba", ""], ["^(?:|a)*$", "aa", ""],
        ["(?<=(😀))a", "😀a", ""], ["(b)?a\\1", "a", ""], ["(?:)", "😀", ""],
        ["(k)(σ)", "Kς", "i"], ["(𐐀)", "𐐨", "i"],
    ];
    for (let i = 0; i < 512; i++) {
        const pattern = pick(["^", "", "(?<!z)"]) + "(" + pick(atoms) + pick(suffix) + ")" +
            pick(["", "$", "(?=a)", pick(atoms) + pick(suffix)]);
        const text = Array.from({length:pick([0,1,4,9,13])}, () => pick(["a","b","😀","K","ς","A","7","\n"])).join("");
        rows.push([pattern, text, pick(["", "i", "m", "is"])]);
    }
    return rows.map(([pattern, text, flags]) => {
        // Probe each scalar boundary. V8's unanchored search for /[^K]?$/u
        // can skip a final supplementary character when choosing the start.
        const probe = new RegExp(pattern, flags + "duy");
        let found;
        for (let index = 0; index <= text.length; index += text.codePointAt(index) > 0xffff ? 2 : 1) {
            probe.lastIndex = index;
            found = probe.exec(text);
            if (found) break;
        }
        const groups = found?.indices.map((position, i) => position && [...position, found[i]]) ?? null;
        return { pattern, text, flags, groups };
    });
}

test("pattern captures and UTF-16 positions agree with Unicode 17 JavaScript", context => {
    const seed = 0x413587ab;
    const { node, v8, unicode } = process.versions;
    if (unicode !== "17.0") throw new Error("Unicode 17.0 reference required, found " + unicode);
    const rows = searches(seed);
    context.diagnostic(JSON.stringify({ seed, node, v8, unicode, cases:rows.length }));
    const data = Buffer.from(JSON.stringify(rows)).toString("base64");
    run(["Fault.cs", "storage/Root.cs", "text/Position.cs", "text/Search.cs",
        ...["", "Create", "Sets", "Steps", "Data", "Search"].map(suffix => "patterns/Pattern" + suffix + ".cs")],
        `using System;
using System.Text.Json;
namespace Tsonic.Generated;
static class Messages {
    internal const string Group = "group", Order = "order", Foreign = "foreign", Separator = "separator";
}
class Probe {
    static void Main() {
        using var rows = JsonDocument.Parse(Convert.FromBase64String("${data}"));
        foreach (var row in rows.RootElement.EnumerateArray()) {
            string flags = row.GetProperty("flags").GetString()!;
            var pattern = new PatternProgram(row.GetProperty("pattern").GetString()!,
                flags.Contains('i'), flags.Contains('m'), flags.Contains('s'));
            var text = Text.Import(row.GetProperty("text").GetString());
            var result = pattern.Search(text, 0);
            var expected = row.GetProperty("groups");
            if (result == null ? expected.ValueKind != JsonValueKind.Null :
                expected.ValueKind != JsonValueKind.Array || expected.GetArrayLength() != result.Positions.Length)
                throw new Exception(row.ToString());
            if (result != null) for (int i = 0; i < result.Positions.Length; ++i) {
                var want = expected[i];
                if (result.Positions[i] is not Extent range) {
                    if (want.ValueKind != JsonValueKind.Null) throw new Exception(row.ToString());
                    continue;
                }
                var group = Text.Section(text, range);
                if (want.ValueKind != JsonValueKind.Array || range.First != want[0].GetUInt32() ||
                    range.Last != want[1].GetUInt32() || Text.Export(group) != want[2].GetString())
                    throw new Exception(row.ToString() + " group " + i);
                group.End();
            }
            text.End();
        }
    }
}`);
});
