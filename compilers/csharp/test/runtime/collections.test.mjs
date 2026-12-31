import test from "node:test";
import { run } from "./probe.mjs";

const files = [
    "Fault.cs",
    "collections/Items.cs",
    "collections/List.cs",
    "collections/Fixed.cs",
    "collections/Slice.cs",
    "storage/Capacity.cs",
];
const header = `using System;
namespace Tsonic.Runtime;
static class Messages { internal const string Bounds="index", Order="order", Key="key", Separator="separator"; }
`;

const policy = `
struct Value : Items<int>
{
    public static bool Releases => true;
    public static int Copy(int value) => value;
    public void Release(ref int value)
    {
        int id = value;
        value = 0;
        Probe.trace += "V" + id;
        Probe.inspect();
        if (id % 2 == 1) throw new Fault(id.ToString());
    }
}
`;

const changes = `
class Probe
{
    internal static string trace = "";
    internal static Action inspect = () => {};
    static ListBlock<int,Value> list;

    static void Shrink()
    {
        trace = "";
        list.Add(2); list.Add(1); list.Add(3); list.Add(4);
        inspect = () => { if (list.Count() != 1 || list.Element(0) != 2) throw new Exception("length"); };
        try { list.Resize(1, 0); throw new Exception(); } catch (Fault e) when (e.Message == "1") {}
        inspect = () => { if (list.Count() != 0) throw new Exception("clear"); };
        list.Clear();
        if (trace != "V4V3V1V2" || !list.HasStorage) throw new Exception(trace);
        list.End();
    }
    static void BoundsAndUnpack()
    {
        inspect = () => {};
        trace = "";
        Bounds.Through(uint.MaxValue, uint.MaxValue, 7);
        Bounds.Below(uint.MaxValue - 1, uint.MaxValue, 7);
        try { Bounds.Below(uint.MaxValue, uint.MaxValue, 7); throw new Exception(); } catch (Fault) {}
        try { Bounds.Through(1, 0, 7); throw new Exception(); } catch (Fault) {}
        if (trace != "") throw new Exception("before handoff");
        list.Add(1); list.Add(2); list.Add(3); list.Add(4); list.Add(5);
        int head = list.TakeAt(0);
        ListBlock<int,Value> rest = default;
        rest.Range(ref list, 3, uint.MaxValue);
        try { list.EndRange(1, 3); throw new Exception(); } catch (Fault e) when (e.Message == "3") {}
        list.FinishUnpack();
        try { rest.End(); throw new Exception(); } catch (Fault e) when (e.Message == "5") {}
        try { new Value().Release(ref head); throw new Exception(); } catch (Fault e) when (e.Message == "1") {}
        if (trace != "V3V2V5V4V1" || list.HasStorage) throw new Exception(trace);
    }
    static void Replace()
    {
        inspect = () => {};
        trace = "";
        list.Add(1);
        ListBlock<int,Value> next = default;
        next.Add(2);
        try { try { list.End(); } finally { list = next.Take(); } throw new Exception("missing failure"); }
        catch (Fault error) when (error.Message == "1") {}
        if (next.HasStorage || list.Count() != 1 || list.Element(0) != 2) { throw new Exception("transfer"); }
        list.End();
        next.End();
        if (trace != "V1V2") { throw new Exception(trace); }
    }
    static void Main() { Shrink(); BoundsAndUnpack(); Replace(); }
}`;

test("collection changes publish the specified state before each possibly failing end", () => {
    run(files, header + policy + changes);
});

const growth = `
partial struct Text
{
    internal readonly uint Reserved => backing is Buffer buffer ? (uint)buffer.Data.Length : units;
}

struct Tracked : Items<int>
{
    public static bool Releases => true;
    internal static int ends, copies;
    public static int Copy(int value) { ++copies; return value; }
    public void Release(ref int value)
    {
        if (value == 0) throw new Exception("vacant");
        value = 0;
        ++ends;
    }
}

class Probe
{
    static void Main()
    {
        var text = Text.Import("a");
        var view = text;
        var suffix = Text.Literal("x");
        var list = ListBlock<int,Tracked>.Create(1);
        list.Element(0) = 7;
        ListBlock<int,Tracked> item = default;
        item.Add(8);
        ListBlock<int,Tracked> fresh = default;
        fresh.Append(2, list.Part());
        if (fresh.Reserved != 3) throw new Exception("literal capacity");
        fresh.End();
        long units = 0, elements = 0;
        for (int i = 0; i < 4096; ++i)
        {
            uint previous = text.Reserved, count = list.Reserved;
            var pending = item.Copy();
            try
            {
                if (i == 1) throw new Fault("before");
                Text.Extend(ref text, suffix);
                list.AppendOwned(0, pending.Take());
                if (i == 2) throw new Fault("after");
            }
            catch (Fault f)
            {
                if (f.Message == "before" && (Text.Export(text) != "ax" || list.Count() != 2)) throw new Exception();
                if (f.Message == "after" && (Text.Export(text) != "axx" || list.Count() != 3)) throw new Exception();
            }
            finally { pending.End(); }
            if (previous != text.Reserved) units += text.Reserved;
            if (count != list.Reserved) elements += list.Reserved;
        }
        if (Text.Export(view) != "a" || Text.Export(text) != "a" + new string('x',4095)) throw new Exception("view");
        if (units > 16384 || elements > 16384 || list.Count() != 4096) throw new Exception("growth");
        if (Tracked.ends != 2 || Tracked.copies != 4097) throw new Exception("prefix copied or ended");
        item.End(); list.End();
        if (Tracked.ends != 4099) throw new Exception("owner imbalance");
    }
}`;

test("replacement grows geometrically, preserves shared prefixes and ends each claim once", () => {
    run([...files, "text/Format.cs", "numbers/NumberText.cs"], header + growth, {
        "collections/List.cs": [
            "private readonly uint CapacityUsed",
            "internal readonly uint Reserved => CapacityUsed; private readonly uint CapacityUsed",
        ],
    });
});

const prepared = `
class Probe
{
    static string Show(Text t) => Text.Export(t);
    static void Main()
    {
        var text = Text.Import("abc");
        var old = text;
        var suffix = Text.Import("🌙");
        var tail = Text.Concat([Text.Part.Of(suffix), Text.Part.Of(-12), Text.Part.Of(false)]);
        Text.Extend(ref text, tail);
        var held = text;
        if (Show(held) != "abc🌙-12false" || Show(old) != "abc") throw new Exception("claim");
        uint scan = 0;
        foreach (uint c in new uint[] {97,98,99,0x1f319,45,49,50,102,97,108,115,101})
            if (!text.TryNextScalar(ref scan, out uint at) || at != c) throw new Exception("scalar");
        if (text.TryNextScalar(ref scan, out _) || scan != 13) throw new Exception("end");
        var other = Text.Concat(old, old);
        var bracketed = Text.Concat("{", old, "}");
        if (Show(bracketed) != "{abc}") throw new Exception("typed parts");
        if (Show(other) != "abcabc" || Show(old) != "abc") throw new Exception("copy");
        var self = Text.Import("pair");
        Text.Extend(ref self, self);
        if (Show(self) != "pairpair") throw new Exception("same block");
        Text.Extend(ref self, default);
        if (Show(self) != "pairpair") throw new Exception("empty suffix");
    }
}`;

const formatted = [...files, "text/Text.cs", "text/Format.cs", "numbers/NumberText.cs"];
test("prepared parts preserve prefixes and scalar traversal skips surrogate halves", () =>
    run(formatted, header + prepared));
test("a count wider than a CLR span follows the terminal storage rule before access", () => {
    run(
        files,
        header +
            `
sealed class Exhausted : Exception { }
static class Environment {
    internal static void FailFast(string message, Exception error = null) => throw new Exhausted();
}
static class Probe {
    public static void Main() {
        const uint large = 1U + int.MaxValue;
        try { _ = ListBlock<byte, PlainItems<byte>>.Create(large); throw new Exception("writable block"); }
        catch (Exhausted) {}
        try { _ = Capacity.Grow(1, large); throw new Exception("growth"); }
        catch (Exhausted) {}
        byte[] item = [5];
        var one = new Slice<byte>(item, 1);
        one.Span()[0] = 6;
        if (one.ReadOnlySpan()[0] != 6 || item[0] != 6) { throw new Exception("live range"); }
    }
}`,
    );
});

test("managed list export preserves repeated identities after the list ends", () => {
    run(
        [...files, "collections/ManagedArrays.cs", "storage/Managed.cs", "numbers/SmallFloat.cs", "text/Message.cs"],
        header +
            `
class Probe {
    static void Main() {
        var a = new object();
        var b = new object();
        var items = ManagedArrays.Import(new[] { a, b, a });
        object[] results;
        try { results = ManagedArrays.Export<object>(items); }
        finally { items.End(); }
        GC.Collect(2, GCCollectionMode.Forced, true, true);
        if (results.Length != 3 || results[0] != a || results[1] != b || results[2] != a)
            throw new Exception("lost identity");
    }
}`,
    );
});

test("the operation supplies the caller after a list moves and after a failed item end", () => {
    run(
        files,
        header +
            `
readonly struct EndOn(object caller) : Items<int>
{
    public static bool Releases => true;
    public void Release(ref int item)
    {
        if (caller != Probe.Owner) { throw new Exception("missing caller"); }
        Probe.Trace += item;
        if (item == 2) { throw new Fault("two"); }
    }
}
static class Probe
{
    internal static readonly object Owner = new();
    internal static string Trace = "";

    static void Main()
    {
        var list = ListBlock<int, EndOn>.Adopt([1, 2, 3]);
        var moved = list.Take();
        EndOn policy = new(Owner);
        try { moved.Clear(policy); throw new Exception("lost item failure"); }
        catch (Fault fault) when (fault.Message == "two") {}
        moved.Add(4);
        moved.DiscardLast(policy);
        moved.Add(5);
        moved.End(policy);
        if (Trace != "32145") { throw new Exception(Trace); }
    }
}`,
    );
});

test("dense fixed literals copy the checked extent and never retain a source span", () => {
    run(
        files,
        header +
            `
[System.Runtime.CompilerServices.InlineArray(3)]
struct Three : Extent<int,Three>
{
    private int first;
    public static uint Length => 3;
    public static Span<int> Write(ref Three source) => source;
    public static ReadOnlySpan<int> Read(in Three source) => source;
}
class Probe
{
    static void Main()
    {
        Span<int> items = stackalloc int[] { 2, 3, 5 };
        var row = Fixed<int,Three>.Create(items);
        items[1] = 7;
        if (Three.Read(in row.Data)[1] != 3) throw new Exception("retained source");
        _ = Fixed<int,V0<int>>.Create([]);
        try { _ = Fixed<int,Three>.Create([1, 2]); }
        catch (InvalidOperationException) { return; }
        throw new Exception("wrong extent");
    }
}`,
    );
});
