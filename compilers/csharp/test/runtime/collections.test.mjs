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

const value = `
struct Value(int value) : IStored<Value>
{
    private int value = value;
    public static implicit operator Value(int value) => new(value);
    public static implicit operator int(Value item) => item.value;
    public Value Copy(in Value item) => item;
    public void Release(ref Value item, object? caller)
    {
        int id = item;
        item = 0;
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
    static ListBlock<Value> list;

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
        Bounds.Through(uint.MaxValue, uint.MaxValue);
        Bounds.Below(uint.MaxValue - 1, uint.MaxValue);
        try { Bounds.Below(uint.MaxValue, uint.MaxValue); throw new Exception(); } catch (Fault) {}
        try { Bounds.Through(1, 0); throw new Exception(); } catch (Fault) {}
        if (trace != "") throw new Exception("before handoff");
        list.Add(1); list.Add(2); list.Add(3); list.Add(4); list.Add(5);
        Value head = list.TakeAt(0);
        ListBlock<Value> rest = default;
        rest.Range(ref list, 3, uint.MaxValue);
        try { list.EndRange(1, 3); throw new Exception(); } catch (Fault e) when (e.Message == "3") {}
        list.FinishUnpack();
        try { rest.End(); throw new Exception(); } catch (Fault e) when (e.Message == "5") {}
        try { Ask.End(ref head); throw new Exception(); } catch (Fault e) when (e.Message == "1") {}
        if (trace != "V3V2V5V4V1" || list.HasStorage) throw new Exception(trace);
    }
    static void Replace()
    {
        inspect = () => {};
        trace = "";
        list.Add(1);
        ListBlock<Value> next = default;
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
    run(files, header + value + changes);
});

const growth = `
struct Tracked(int value) : IStored<Tracked>
{
    private int value = value;
    public static implicit operator Tracked(int value) => new(value);
    public static implicit operator int(Tracked item) => item.value;
    internal static int ends, copies;
    public Tracked Copy(in Tracked item) { ++copies; return item; }
    public void Release(ref Tracked item, object? caller)
    {
        if (item == 0) throw new Exception("vacant");
        item = 0;
        ++ends;
    }
}

class Probe
{
    static void Main()
    {
        var text = StringBoundary.Import("a");
        var view = text;
        var suffix = "x";
        var list = ListBlock<Tracked>.Create(1);
        list.Element(0) = 7;
        ListBlock<Tracked> item = default;
        item.Add(8);
        ListBlock<Tracked> fresh = default;
        fresh.Append(2, list.Part());
        if (fresh.Reserved != 3) throw new Exception("literal capacity");
        fresh.End();
        long elements = 0;
        for (int i = 0; i < 4096; ++i)
        {
            uint count = list.Reserved;
            var pending = item.Copy();
            try
            {
                if (i == 1) throw new Fault("before");
                text += suffix;
                list.AppendOwned(0, pending.Take());
                if (i == 2) throw new Fault("after");
            }
            catch (Fault f)
            {
                if (f.Message == "before" && (text != "ax" || list.Count() != 2)) throw new Exception();
                if (f.Message == "after" && (text != "axx" || list.Count() != 3)) throw new Exception();
            }
            finally { pending.End(); }
            if (count != list.Reserved) elements += list.Reserved;
        }
        if (view != "a" || text != "a" + new string('x',4095)) throw new Exception("view");
        if (elements > 16384 || list.Count() != 4096) throw new Exception("growth");
        if (Tracked.ends != 2 || Tracked.copies != 4097) throw new Exception("prefix copied or ended");
        item.End(); list.End();
        if (Tracked.ends != 4099) throw new Exception("owner imbalance");
    }
}`;

test("list replacement grows geometrically, preserves shared prefixes and ends each claim once", () => {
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
    static void Main()
    {
        var text = StringBoundary.Import("abc");
        var old = text;
        var suffix = StringBoundary.Import("🌙");
        var tail = string.Concat(suffix, StringFormat.Of(-12), StringFormat.Of(false));
        text += tail;
        var held = text;
        if (held != "abc🌙-12false" || old != "abc") throw new Exception("claim");
        uint scan = 0;
        foreach (uint c in new uint[] {97,98,99,0x1f319,45,49,50,102,97,108,115,101})
            if (!StringScalars.TryNextScalar(text, ref scan, out var at) || at.Value != c) throw new Exception("scalar");
        if (StringScalars.TryNextScalar(text, ref scan, out _) || scan != 13) throw new Exception("end");
        var other = string.Concat(old, old);
        var bracketed = string.Concat("{", old, "}");
        if (bracketed != "{abc}") throw new Exception("typed parts");
        if (other != "abcabc" || old != "abc") throw new Exception("copy");
        var self = StringBoundary.Import("pair");
        self += self;
        if (self != "pairpair") throw new Exception("same block");
        self += "";
        if (self != "pairpair") throw new Exception("empty suffix");
    }
}`;

const formatted = [...files, "text/Scalars.cs", "text/Format.cs", "numbers/NumberText.cs"];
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
        try { _ = ListBlock<byte>.Create(large); throw new Exception("writable block"); }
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
        try {
            ManagedArrays.Import(new object?[] { a, null });
            throw new Exception("accepted absent reference");
        } catch (InvalidOperationException) {}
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
struct EndOn(int value) : IStored<EndOn>
{
    private int value = value;
    public static implicit operator EndOn(int value) => new(value);
    public static implicit operator int(EndOn item) => item.value;
    public EndOn Copy(in EndOn item) => throw new InvalidOperationException("Copy of a value that only moves");
    public void Release(ref EndOn item, object? caller)
    {
        if (caller != Probe.Owner) { throw new Exception("missing caller"); }
        Probe.Trace += item.value;
        if (item == 2) { throw new Fault("two"); }
    }
}
static class Probe
{
    internal static readonly object Owner = new();
    internal static string Trace = "";

    static void Main()
    {
        var list = ListBlock<EndOn>.Adopt([1, 2, 3]);
        var moved = list.Take();
        try { moved.Clear(Owner); throw new Exception("lost item failure"); }
        catch (Fault fault) when (fault.Message == "two") {}
        moved.Add(4);
        moved.DiscardLast(Owner);
        moved.Add(5);
        moved.End(Owner);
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

test("an optional item is absent before its end runs, and an absent loan stays apart from a default", () => {
    run(
        [...files, "collections/Maybe.cs"],
        header +
            value +
            `
class Probe
{
    internal static string trace = "";
    internal static Action inspect = () => {};
    static ref readonly int Forward(in int value) => ref Again(in value);
    static ref readonly int Again(in int value) => ref value;

    static void Main()
    {
        var item = new Maybe<Value>(3);
        try { Ask.End(ref item); throw new Exception("missing failure"); }
        catch (Fault fault) when (fault.Message == "3") {}
        if (item.HasValue) throw new Exception("still present");
        Ask.End(ref item);
        if (trace != "V3") throw new Exception(trace);

        int zero = 0;
        if (Absent.Is(in Forward(in zero)) || !Absent.Is(in Forward(in Absent.Of<int>()))) throw new Exception("loan");
        var present = new Maybe<int>(0);
        Maybe<int> none = default;
        if (Absent.Is(in Maybe.Place(in present)) || !Absent.Is(in Maybe.Place(in none))) throw new Exception("place");
        if (Maybe.Nullable(present) != 0 || Maybe.Nullable(none) != null) throw new Exception("nullable");
        int? direct = 0;
        if (Absent.Is(in Absent.Place(in direct))) throw new Exception("direct");
        direct = null;
        if (!Absent.Is(in Absent.Place(in direct))) throw new Exception("direct null");
        string? text = "";
        if (Absent.Reference(in Absent.Place(in text)) != "") throw new Exception("text");
    }
}`,
    );
});
