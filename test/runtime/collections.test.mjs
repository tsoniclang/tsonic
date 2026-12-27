import test from "node:test";
import { run } from "./probe.mjs";

const files = ["Fault.cs", "collections/Items.cs", "collections/List.cs", "collections/Fixed.cs",
    "collections/Slice.cs", "collections/Entries.cs", "collections/Map.cs", "storage/Pending.cs"];
const header = `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Bounds="index", Order="order", Key="key", Separator="separator"; }
`;

const policy = `
struct Key : KeyPolicy<int>
{
    public static bool Releases => true;
    public static uint Hash(int k) { ++Probe.lookups; return 1; }
    public static bool Equal(int a, int b) => a % 10 == b % 10;
    public static void End(ref int key) { Probe.trace += "K" + key; key = 0; }
}

struct Value : Items<int>
{
    public static bool Releases => true;
    public static int Copy(int value) => value;
    public static void End(ref int value)
    {
        int id = value;
        value = 0;
        Probe.trace += "V" + id;
        Probe.inspect();
        if (id % 2 == 1) throw new Fault(id.ToString());
    }
}

struct TableEnd : PendingAction
{
    public static void Step(ref Pending pending)
    {
        ref var m = ref pending.Data<MapBlock<int,int,Key,Value>>();
        if (pending.Advance() != 0) m.FinishLastKey();
        if (m.Count() != 0) Work<ItemEnd>.Push(ref pending, ref m.DetachLast());
        else { m.End(); pending.Pop(); }
    }
}
struct ItemEnd : PendingAction
{
    public static void Step(ref Pending pending)
    {
        try { Value.End(ref pending.Data<int>()); }
        catch (Fault e) { pending.Error = e; }
        pending.Pop();
    }
}`;

const changes = `
class Probe
{
    internal static int lookups;
    internal static string trace = "";
    internal static Action inspect = () => {};
    static MapBlock<int,int,Key,Value> table;
    static ListBlock<int,Value> list;

    static void Replace(bool known)
    {
        trace = "";
        table.Put(1, 3); table.Put(2, 4);
        uint id = table.Require(1, 7);
        inspect = () => {
            if (table.ValueAt(id) != 0 || table.KeyAt(id) != 1) throw new Exception("installed early");
        };
        if (table.Get(known ? 1 : 9) != (known ? 3 : (int?)null)) throw new Exception("wrong entry");
        lookups = 0;
        try {
            table.Put(11, 5);
            throw new Exception("missed failure");
        }
        catch (Fault e) when (e.Message == "3") {}
        if (trace != "K11V3" || table.ValueAt(id) != 5 || lookups != (known ? 0 : 1)) throw new Exception(trace);
        if (table.Replace(12, 6) != 4 || trace != "K11V3K12") throw new Exception("replace consumed old");
        inspect = () => {};
        table.Put(3, 7);
        if (table.Remove(2) != 6) throw new Exception();
        table.Put(2, 9);
        uint scan = 0;
        foreach (int key in new [] {1,3,2})
            if (!table.TryNextLive(ref scan, out uint at) || table.KeyAt(at) != key) throw new Exception("entry");
        if (table.TryNextLive(ref scan, out _)) throw new Exception("past end");
        trace = "";
        inspect = () => {
            uint cursor = 0;
            if (table.Count() != 0 || table.Find(1) != 0 || table.TryNextLive(ref cursor, out _))
                throw new Exception("visible during clear");
        };
        try { table.Clear(); throw new Exception(); } catch (Fault e) when (e.Message == "5") {}
        if (trace != "V9K2V7K3V5K1" || !table.HasStorage) throw new Exception(trace);
        inspect = () => {};
        table.Put(4, 1); table.Put(2, 3); table.Put(3, 5);
        table.Remove(2);
        trace = "";
        try { Work<TableEnd>.Run(ref table); throw new Exception(); } catch (Fault e) when (e.Message == "1") {}
        if (trace != "V5K3V1K4" || table.HasStorage) throw new Exception(trace);
    }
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
        rest.Range(in list, 3, uint.MaxValue);
        try { list.EndRange(1, 3); throw new Exception(); } catch (Fault e) when (e.Message == "3") {}
        list.FinishUnpack();
        try { rest.End(); throw new Exception(); } catch (Fault e) when (e.Message == "5") {}
        try { Value.End(ref head); throw new Exception(); } catch (Fault e) when (e.Message == "1") {}
        if (trace != "V3V2V5V4V1" || list.HasStorage) throw new Exception(trace);
    }
    static void Main() { Replace(false); Replace(true); Shrink(); BoundsAndUnpack(); }
}`;

test("collection changes publish the specified state before each possibly failing end", () => {
    run(files, header + policy + changes);
});

const growth = `
partial struct Text
{
    internal unsafe readonly uint Reserved => block == null ? 0 : block->Capacity;
}

struct Tracked : Items<int>
{
    public static bool Releases => true;
    internal static int ends, copies;
    public static int Copy(int value) { ++copies; return value; }
    public static void End(ref int value)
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
        var view = text.Copy();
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
                if (f.Message == "before" && (Text.Units(text) != 2 || list.Count() != 2)) throw new Exception();
                if (f.Message == "after" && (Text.Units(text) != 3 || list.Count() != 3)) throw new Exception();
            }
            finally { pending.End(); }
            if (previous != text.Reserved) units += text.Reserved;
            if (count != list.Reserved) elements += list.Reserved;
        }
        if (Text.Export(view) != "a" || Text.Export(text) != "a" + new string('x',4095)) throw new Exception("view");
        if (units > 16384 || elements > 16384 || list.Count() != 4096) throw new Exception("growth");
        if (Tracked.ends != 2 || Tracked.copies != 4097) throw new Exception("prefix copied or ended");
        text.End(); view.End(); item.End(); list.End();
        if (Tracked.ends != 4099) throw new Exception("owner imbalance");
    }
}`;

test("replacement grows geometrically, preserves shared prefixes and ends each claim once", () => {
    run([...files, "text/Format.cs", "numbers/NumberText.cs"], header + growth, {
        "collections/List.cs": ["private uint capacity;", "private uint capacity; internal uint Reserved => capacity;"],
    });
});

const prepared = `
class Probe
{
    static string Show(Text t) => Text.Export(t);
    static void Main()
    {
        if (Environment.Is64BitProcess && System.Runtime.CompilerServices.Unsafe.SizeOf<TextBlock>() != 16)
            throw new Exception("text header");
        var text = Text.Import("abc");
        var old = text.Copy();
        var suffix = Text.Import("🌙");
        var tail = Text.Concat([Text.Part.Of(suffix.Take()), Text.Part.Of(-12), Text.Part.Of(false)]);
        Text.Extend(ref text, tail.Take());
        var held = text.Take();
        if (!Text.IsEmpty(text) || Show(held) != "abc🌙-12false" || Show(old) != "abc") throw new Exception("claim");
        text = held.Take();
        uint scan = 0;
        foreach (uint c in new uint[] {97,98,99,0x1f319,45,49,50,102,97,108,115,101})
            if (!text.TryNextScalar(ref scan, out uint at) || at != c) throw new Exception("scalar");
        if (text.TryNextScalar(ref scan, out _) || scan != Text.Units(text)) throw new Exception("end");
        text.End();
        var whole = Text.Import(" abc ");
        var view = Text.Trim(whole);
        whole.End();
        Text.Extend(ref view, old.Copy());
        held = view.Take();
        if (Show(held) != "abcabc" || Show(old) != "abc") throw new Exception("slice");
        var other = Text.Concat([Text.Part.Of(old.Copy()), Text.Part.Of(old.Copy())]);
        if (Show(other) != "abcabc" || Show(old) != "abc") throw new Exception("copy");
        other.End(); old.End(); held.End();
        var self = Text.Import("pair");
        Text.Extend(ref self, self.Copy());
        if (Show(self) != "pairpair") throw new Exception("same block");
        Text.Extend(ref self, default);
        if (Show(self) != "pairpair") throw new Exception("empty suffix");
        self.End();
    }
}`;

const unpack = `
class Probe
{
    internal static int Frees;
    static void Main()
    {
        var xs = ListBlock<Text,TextItems>.Create(2);
        xs.Element(0) = Text.Concat([Text.Part.Of(Text.Literal("s")), Text.Part.Of(Text.Literal("a"))]);
        xs.Element(1) = Text.Concat([Text.Part.Of(Text.Literal("s")), Text.Part.Of(Text.Literal("b"))]);
        Text first = xs.TakeAt(0);
        xs.EndRange(1, uint.MaxValue);
        xs.FinishUnpack();
        if (Frees != 1 || Text.Export(first) != "sa") throw new Exception("remainder");
        first.End();
        if (Frees != 2) throw new Exception("named item");
    }
}`;

const formatted = [...files, "text/Text.cs", "storage/TextBlock.cs", "text/Search.cs",
    "text/Format.cs", "text/TextItems.cs", "numbers/NumberText.cs"];
test("prepared parts preserve views and scalar traversal skips surrogate halves", () => run(formatted,
    header + prepared));
test("unpacking a text list frees the unnamed remainder once before returning the first claim", () => {
    run(formatted, header + unpack, {
        "storage/TextBlock.cs": ["Allocation.Free(block);", "{ ++Probe.Frees; Allocation.Free(block); }"],
    });
});

test("readers of one table keep independent entry numbers", () => {
    run(files, header + `
class Probe
{
    static MapBlock<int,int,Counted,PlainItems<int>> map;
    struct Counted : KeyPolicy<int>
    {
        public static bool Releases => false;
        [ThreadStatic] public static int calls;
        public static uint Hash(int key) { ++calls; return (uint)key; }
        public static bool Equal(int a, int b) => a == b;
        public static void End(ref int key) {}
    }

    static void Main()
    {
        for (int i = 0; i < 64; i++) map.Put(i, i + 1);
        if (map.Get(1) != 2) throw new Exception();
        var reader = new System.Threading.Thread(() => {
            for (int i = 0; i < 40000; i++)
                if (map.Get(i % 64) != i % 64 + 1) throw new Exception();
        });
        reader.Start();
        for (int i = 0; i < 40000; i++)
            if (map.Get(1) != 2) throw new Exception();
        reader.Join();
        Counted.calls = 0;
        map.Put(1, 8);
        if (Counted.calls != 0 || map.Get(1) != 8) throw new Exception();
        map.End();
    }
}`);
});

test("a count wider than a CLR span follows the terminal storage rule before access", () => {
    run(files, header + `
sealed class Exhausted : Exception { }
static class Environment {
    internal static void FailFast(string message, Exception error = null) => throw new Exhausted();
}
static class Probe {
    public static unsafe void Main() {
        var large = new Slice<byte>(null, 1U + int.MaxValue);
        try { _ = large.Span(); throw new Exception("writable span"); }
        catch (Exhausted) {}
        try { _ = large.ReadOnlySpan(); throw new Exception("read-only span"); }
        catch (Exhausted) {}
        byte item = 5;
        var one = new Slice<byte>(&item, 1);
        one.Span()[0] = 6;
        if (one.ReadOnlySpan()[0] != 6) throw new Exception("live range");
    }
}`);
});

test("managed list export preserves repeated identities after the list ends", () => {
    run([...files, "collections/ManagedArrays.cs", "storage/Managed.cs", "storage/Root.cs",
        "numbers/SmallFloat.cs", "text/Message.cs"], header + `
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
}`);
});
