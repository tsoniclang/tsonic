import test from "node:test";
import { run } from "./probe.mjs";

const files = ["Fault.cs", "collections/Items.cs", "collections/List.cs", "collections/Fixed.cs",
    "collections/Slice.cs", "collections/Entries.cs", "collections/Map.cs", "storage/Pending.cs"];
const header = `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Bounds="index", Order="order", Key="key"; }
`;

const policy = `
struct Key : KeyPolicy<int>
{
    public static uint Hash(int k) { ++Probe.lookups; return 1; }
    public static bool Equal(int a, int b) => a % 10 == b % 10;
    public static void End(ref int key) { Probe.trace += "K" + key; key = 0; }
}

struct Value : Items<int>
{
    public static bool Releases => true;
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

    static void Replace()
    {
        table.Put(1, 3); table.Put(2, 4);
        uint id = table.Require(1);
        inspect = () => {
            if (table.ValueAt(id) != 0 || table.KeyAt(id) != 1) throw new Exception("installed early");
        };
        lookups = 0;
        try { table.Put(11, 5); throw new Exception("missed failure"); }
        catch (Fault e) when (e.Message == "3") {}
        if (trace != "K11V3" || table.ValueAt(id) != 5 || lookups != 1) throw new Exception(trace);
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
        inspect = () => { if (list.Count() != 1 || list.At(0) != 2) throw new Exception("length"); };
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
        int head = list.TakeAt(0);
        ListBlock<int,Value> rest = default;
        rest.Range(in list, 3, uint.MaxValue);
        try { list.EndRange(1, 3); throw new Exception(); } catch (Fault e) when (e.Message == "3") {}
        list.FinishUnpack();
        try { rest.End(); throw new Exception(); } catch (Fault e) when (e.Message == "5") {}
        try { Value.End(ref head); throw new Exception(); } catch (Fault e) when (e.Message == "1") {}
        if (trace != "V3V2V5V4V1" || list.HasStorage) throw new Exception(trace);
    }
    static void Main() { Replace(); Shrink(); BoundsAndUnpack(); }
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
                text = Text.Extend(suffix, ref text);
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
