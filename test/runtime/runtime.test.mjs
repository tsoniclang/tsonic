import test from "node:test";
import { run, tasks } from "./probe.mjs";

test("the 16-bit formats round once including halfway cases", () => {
    run(["numbers/SmallFloat.cs"], `using System;
namespace Tsonic.Generated;
internal static class Probe {
    static int Main() {
        double mid = 1.00048828125;
        if (SmallFloat.ToHalf(mid) != (Half)1 || SmallFloat.ToHalf(Math.BitIncrement(mid)) <= (Half)1) return 1;
        if (SmallFloat.ToBFloat((1UL << 63) + (1UL << 55) + 1).Bits != 0x5f01) return 2;
        if (SmallFloat.ToBFloat(-0.0).Bits != 0x8000) return 3;
        for (int bits = 0; bits <= ushort.MaxValue; bits++) {
            Half h = BitConverter.UInt16BitsToHalf((ushort)bits);
            if (!Half.IsNaN(h) && BitConverter.HalfToUInt16Bits(SmallFloat.ToHalf((double)h)) != bits) return 4;
            BFloat b = new((ushort)bits);
            if (!double.IsNaN(b) && SmallFloat.ToBFloat((double)b).Bits != bits) return 5;
        }
        return 0;
    }
}`);
});

test("division, shifts and power use the selected width", () => {
    run(["numbers/Number.cs", "Fault.cs"], `namespace Tsonic.Generated;
static class Messages { internal const string ZeroDivisor = "zero", Overflow = "overflow", ShiftRange = "shift"; }
static class Probe {
    static int Main() {
        if (Number.Divide(int.MinValue, -1, false, false, 7) != int.MinValue) return 1;
        if (Number.Divide(int.MinValue, -1, true, true, 7) != 0) return 2;
        if (Number.Power((byte)2, 7, true, 7) != 128) return 3;
        if (Number.Right((sbyte)-1, 4, true, 7) != 15) return 4;
        try { Number.Left((sbyte)64, 1, true, 7); return 5; } catch (Fault e) when (e.Message == "overflow") {}
        try { Number.Right(1, 32, true, 7); return 6; } catch (Fault e) when (e.Message == "shift") {}
        try { Number.Divide(1, 0, false, false, 7); return 7; } catch (Fault e) when (e.Message == "zero" && e.Origin?.Operation == 7) {}
        return 0;
    }
}`);
});

test("reserve preserves items and exchange checks both indexes before mutation", () => {
    run(["storage/Allocation.cs", "collections/Items.cs", "collections/List.cs", "collections/Fixed.cs", "collections/Slice.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Bounds = "index", Order = "order"; }
readonly struct Counting : Items<int>
{
    internal static int Copies;
    public static bool Releases => false;
    public static int Copy(int x) { ++Copies; return x; }
    public static void End(ref int value) {}
}
class Probe
{
    static void Main()
    {
        ListBlock<int, PlainItems<int>> list = default;
        if (list.HasStorage) throw new Exception();
        list.End();
        list.Reserve(2);
        if (!list.HasStorage || list.Count() != 0) throw new Exception();
        list.End();
        if (list.HasStorage || list.Count() != 0) throw new Exception();
        list.End();
        list.Reserve(2);
        list.Add(3);
        list.Insert(0, 4);
        list.Reserve(1024);
        try { list.Exchange(0, 2, 7); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Bounds) {}
        if (list.Element(0) != 4 || list.Count() != 2) throw new Exception();
        try { list.Part(7, 6, 7); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Order) {}
        try { list.Part(7, 7); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Bounds) {}
        try { list.Part(2, 3, 7); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Bounds) {}
        if (list.Part(2, 7).Count() != 0) throw new Exception();
        list.Part(1, 7).Element(0) = 6;
        if (list.Remove(1, 7) != 6) throw new Exception();
        list.Resize(10, 8);
        list.Resize(3, 42);
        list.Resize(10, 8);
        for (uint i = 1; i < 10; ++i) if (list.Element(i) != 8) throw new Exception("suffix");
        var counted = ListBlock<int, Counting>.Filled(2, 1);
        counted.Resize(5, 4);
        counted.Resize(1, 0);
        if (Counting.Copies != 5 || counted.Element(0) != 1) throw new Exception("copy policy");
        counted.End();
        var moved = list.Take();
        list.End();
        if (list.HasStorage || !moved.HasStorage) throw new Exception();
        if (moved.Element(9) != 8 || moved.Element(0) != 4) throw new Exception();
        moved.End();
    }
}`);
});

test("positions keep the original text and reject invalid boundaries and UTF-8", () => {
    run(["storage/Allocation.cs", "storage/TextBlock.cs", "text/Text.cs", "text/Search.cs", "text/Position.cs",
        "text/Format.cs", "numbers/NumberText.cs", "text/Encoding.cs", "collections/Items.cs", "collections/List.cs", "collections/Fixed.cs", "collections/Slice.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages {
    internal const string Bounds = "index", Order = "order", Foreign = "foreign", Separator = "separator";
}
class Probe
{
    static void Main()
    {
        Text empty = default;
        empty.Copy().End();
        Text constant = Text.Literal("abc");
        var alias = constant.Copy();
        constant.End();
        if (alias.Counted || Text.CodeAt(alias, 2) != 'c') throw new Exception();
        alias.End();
        var source = Text.Concat([Text.Part.Of(Text.Literal("β")), Text.Part.Of(Text.Literal("𐀀"))]);
        var at = Text.At16(source, 1).Value;
        if (Text.At16(source, 2).HasValue) throw new Exception();
        var part = Text.Slice(source, at, 7);
        source.End();
        if (!part.Counted || Text.Code(at) != 65536 || Text.CharacterCount(part) != 1) throw new Exception();
        if (Text.Offset16(Text.Literal("β𐀀"), at, 7) != 1) throw new Exception();
        if (!Text.Equal(part, Text.Literal("𐀀")) || Text.Equal(part, Text.Literal("𐀁")) ||
            Text.Equal(part, Text.Literal("𐀀!")) || !Text.Equal(empty, default(Text))) throw new Exception();
        var foreign = Text.Start(Text.Literal("δ𐀀"));
        try { Text.Equal(at, foreign, 7); throw new Exception(); }
        catch (Fault error) when (error.Message == Messages.Foreign) {}
        foreign.End();
        try { Text.Offset16(part, at, 7); throw new Exception(); }
        catch (Fault error) when (error.Message == Messages.Foreign) {}
        var bytes = Text.ToBytes(part);
        var result = Text.FromBytes(bytes.Part()).Value;
        if (Text.FromBytes(bytes.Part(0,3, 7)).HasValue || Text.Compare(result, part) != 0) throw new Exception();
        bytes.End(); result.End(); part.End(); at.End();
    }
}`);
});

test("compaction preserves order across holes and rehashing", () => {
    run(["storage/Allocation.cs", "collections/Items.cs", "collections/Entries.cs", "collections/Map.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Key = "key"; }
class Probe
{
    static void Main()
    {
        MapBlock<uint, int, ScalarKey<uint>, PlainItems<int>> map = default;
        if (map.HasStorage) throw new Exception();
        map.End();
        map.Reserve(2);
        if (!map.HasStorage || map.Count() != 0) throw new Exception();
        for (uint i = 0; i < 100; ++i) map.Put(i, (int)i);
        for (uint i = 1; i < 90; ++i) map.Remove(i);
        map.Put(1, -1);
        if (map.Get(1) != -1) throw new Exception();
        map.Put(0, 17);
        if (map.Get(0) != 17 || map.Get(1) != -1) throw new Exception();
        map.Put(1, 4);
        if (map.Remove(1) != 4) throw new Exception();
        map.Put(1, 5);
        if (map.Get(1) != 5) throw new Exception();
        var other = new MapBlock<uint, int, ScalarKey<uint>, PlainItems<int>>();
        other.Put(2, 6);
        if (other.Get(2) != 6) throw new Exception();
        map.Put(1, 5);
        if (map.Get(0) != 17 || map.Get(1) != 5) throw new Exception();
        other.End();
        map.Reserve(1000);
        if (map.Count() != 12 || map.Replace(90, 91) != 90) throw new Exception();
        uint scan = 0;
        if (!map.TryNextLive(ref scan, out uint first) || map.KeyAt(first) != 0 ||
            !map.TryNextLive(ref scan, out uint second) || map.KeyAt(second) != 90) throw new Exception();
        map.ValueAt(map.Require(1, 7)) = 22;
        if (map.Get(1) != 22 || map.Get(2) != null) throw new Exception();
        map.Clear();
        if (map.Count() != 0 || map.Get(1) != null) throw new Exception();
        map.Put(1, 17);
        if (map.Get(1) != 17) throw new Exception();
        map.End();
        if (map.HasStorage) throw new Exception();
    }
}`);
});

test("interpolation uses shortest digits at each input width", () => {
    run(["storage/Allocation.cs", "storage/TextBlock.cs", "text/Text.cs", "text/Search.cs", "text/Format.cs",
        "numbers/NumberText.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Order = "order", Separator = "separator"; }
class Probe
{
    static void Main()
    {
        var text = Text.Concat([Text.Part.Of(1000000000000000.25), Text.Part.Of(false), Text.Part.Of(-0.0),
            Text.Part.Of(1e-6), Text.Part.Of(1e21), Text.Part.Of(ulong.MaxValue), Text.Part.Brain(0x3dcd),
            Text.Part.Of(double.Epsilon)]);
        if (Text.Compare(text, Text.Literal("1000000000000000.2false-00.0000011e+21184467440737095516150.15e-324")) != 0)
            throw new Exception();
        text.End();
    }
}`);
});

test("numeric parsing checks grammar and rounds the exact decimal once", () => {
    run(["storage/Allocation.cs", "storage/TextBlock.cs", "text/Text.cs", "text/Parse.cs", "numbers/SmallFloat.cs"],
        `using System;
namespace Tsonic.Generated;
class Probe
{
    static void Main()
    {
        if (Text.ParseInteger<ulong>(Text.Literal("18446744073709551615")) != ulong.MaxValue) throw new Exception();
        if (Text.ParseInteger<int>(Text.Literal("-2147483648")) != int.MinValue) throw new Exception();
        if (Text.ParseInteger<uint>(Text.Literal("-1")).HasValue) throw new Exception();
        if (Text.ParseDouble(Text.Literal("1.e9")).HasValue) throw new Exception();
        if (Text.ParseDouble(Text.Literal("5e-324")) != double.Epsilon) throw new Exception();
        if (Text.ParseDouble(Text.Literal("1e+309")).HasValue) throw new Exception();
        if (Text.ParseBFloat(Text.Literal("1.00390625")).Value.Bits != 0x3f80) throw new Exception();
    }
}`);
});

test("Unicode 17 expansion and final sigma include case-ignorable context", () => {
    run(["storage/Allocation.cs", "storage/TextBlock.cs", "text/Text.cs", "text/Search.cs", "text/Case.cs",
        "text/Unicode.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Order = "order", Separator = "separator"; }
class Probe
{
    static void Main()
    {
        var x = Text.Lower(Text.Literal("ΟΣ ΟΣΑ İ"));
        var y = Text.Upper(Text.Literal("ß"));
        if (Text.Compare(x,Text.Literal("ος οσα i\\u0307")) != 0 || Text.Compare(y,Text.Literal("SS")) != 0)
            throw new Exception();
        x.End(); y.End();
    }
}`);
});

test("last strong claim, atomic sharing and guard reentry", () => {
    run(["storage/Allocation.cs", "collections/Items.cs", "sharing/Count.cs", "sharing/Block.cs", "sharing/Shared.cs",
        "sharing/Mutex.cs", "sharing/Atomic.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Reentry = "again"; }
class Probe
{
    static void Main()
    {
        foreach (bool cross in new[] { false, true })
        {
            var a = Atomic<ulong>.Create(ulong.MaxValue, cross);
            var b = a.Copy();
            if (b.Load() != ulong.MaxValue) throw new Exception();
            b.Store(2);
            b.End();
            if (a.Load() != 2) throw new Exception();
            a.End();
            var s = Shared<int, PlainItems<int>>.Create(9, cross);
            var weak = s.Weaken();
            var kept = weak.Upgrade().Value;
            s.End();
            if (kept.Data != 9) throw new Exception();
            kept.End();
            if (weak.Upgrade().HasValue) throw new Exception();
            weak.End();
            var mutex = Mutex<int, PlainItems<int>>.Create(7, cross);
            var guard = mutex.Lock(7);
            guard.Data = 42;
            try { mutex.Lock(7); throw new Exception(); }
            catch (Fault e) when (e.Message == Messages.Reentry) {}
            guard.End();
            var again = mutex.Lock(7);
            if (again.Data != 42) throw new Exception();
            again.End();
            mutex.End();
        }
    }
}`);
});

test("failing value release retains replacement and visits every sibling", () => {
    run(["storage/Allocation.cs", "collections/Items.cs", "collections/List.cs", "collections/Fixed.cs", "collections/Slice.cs",
        "collections/Entries.cs", "collections/Map.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages { internal const string Key="key", Bounds="bounds", Order="order"; }
struct Failing : Items<int> {
    public static bool Releases => true;
    internal static int order;
    public static void End(ref int value) {
        int id = value; value = 0; order = order * 10 + id;
        throw new Fault(id.ToString());
    }
}
class Program {
    static void Main() {
        ListBlock<int,Failing> list = default;
        list.Add(1); list.Add(2);
        list.Reserve(256);
        if (Failing.order != 0) throw new Exception();
        try { list.Clear(); throw new Exception(); }
        catch (Fault e) when (e.Message == "1") {}
        if (list.Count() != 0 || Failing.order != 21) throw new Exception();
        list.End();
        MapBlock<int,int,ScalarKey<int>,Failing> table = default;
        table.Put(1, 3); table.Put(2, 4);
        table.Reserve(256);
        if (Failing.order != 21) throw new Exception();
        try { table.Put(1, 5); throw new Exception(); }
        catch (Fault e) when (e.Message == "3") {}
        if (table.ValueAt(table.Require(1, 7)) != 5) throw new Exception();
        try { table.End(); throw new Exception(); }
        catch (Fault e) when (e.Message == "5") {}
        if (Failing.order != 21345 || table.Count() != 0) throw new Exception();
        table.End();
    }
}`);
});

test("closing a pending chain bypasses catches and owns a queued native result", () => {
    run(tasks, `using System;
using System.Threading.Tasks;
namespace Tsonic.Generated;
static class Probe {
    static int order;
    static async Task<int> Inner(Flow self, Task<int> source) {
        try { return await new Native<int>(self, source, () => throw new Exception(), n => order = n); }
        catch (Fault) { throw new Exception(); }
        finally { order = order * 10 + 2; }
    }
    static async Task<int> Outer(Flow self, Job<int,PlainItems<int>> job) {
        try { return await job.Wait(self); }
        finally { order = order * 10 + 3; }
    }
    static void Main() => Loop.Run(() => {
        var source = new TaskCompletionSource<int>();
        var inner = new Execution<int,PlainItems<int>>();
        var outer = new Execution<int,PlainItems<int>>();
        var job = outer.Attach(Outer(outer, inner.Attach(Inner(inner, source.Task))));
        source.SetResult(1);
        job.End();
        if (order != 123) throw new Exception();
        job.End();
        Loop.Current.Events.Post(() => { if (order != 123) throw new Exception(); });
    });
}`);
});

test("background failure is delivered on the dispatcher outside the initiating statement", () => {
    run(tasks, `using System;
using System.Threading.Tasks;
namespace Tsonic.Generated;
static class Probe {
    static void Main() {
        bool delivered = false;
        int owner = Environment.CurrentManagedThreadId;
        Loop.Run(() => {
            var service = typeof(Action<Action,Action,Func<Exception,bool>,Func<Exception,bool>>);
            var install = (Action<Action,Action,Func<Exception,bool>,Func<Exception,bool>>)Loop.Current.GetService(service)!;
            install(() => {}, () => {}, _ => false,
                error => delivered = error.Message == "late" && owner == Environment.CurrentManagedThreadId);
            var body = new Execution<int,PlainItems<int>>();
            var job = body.Attach(Task.FromException<int>(new Fault("late")));
            job.Background();
            if (delivered) throw new Exception();
        });
        if (!delivered) throw new Exception();
    }
}`);
});

test("a cursor holds its unopened inputs and disposes only the parked producer", () => {
    run([...tasks, "async/Sequence.cs", "async/AsyncSequence.cs"], `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Tsonic.Generated;
static class Probe {
    static int order;
    sealed class Direct : Iterator<int> {
        protected override IEnumerator<int> Produce() {
            if (Interrupted) { order = 1; yield break; }
            try { yield return 3; throw new Exception(); }
            finally { order = order * 10 + 2; }
        }
    }
    sealed class Protected : Producer<int, PlainItems<int>> {
        internal async Task<Unit> Execute() {
            await Open();
            try { await Offer(3); throw new Exception(); }
            finally { order = order * 10 + 3; }
        }
    }
    static void One(Cursor<int> cursor) {
        var turn = cursor.Take().Next();
        if (!turn.More || turn.Item != 3) throw new Exception();
        var rest = turn.Rest;
        rest.End();
        rest.End();
    }
    static void Main() => Loop.Run(() => {
        var unopened = new Direct().Start();
        unopened.End();
        One(new Direct().Start());
        var producer = new Protected();
        One(producer.Start(producer.Execute()));
        if (order != 123) throw new Exception();
    });
}`);
});

test("a worker completes its background result before handing back the join result", () => {
    run([...tasks, "sharing/Entry.cs"], `using System;
using System.Threading.Tasks;
namespace Tsonic.Generated;
static class Probe {
    readonly struct Mark : ReleaseItem<int> {
        internal static int ended;
        public static void End(ref int value) => ended = value;
    }
    static void Main() {
        var caller = Environment.CurrentManagedThreadId;
        var result = Entry.Start<int,PlainItems<int>>(() => {
            var work = new Execution<int,Mark>();
            work.Attach(Task.FromResult(9)).Background();
            return Environment.CurrentManagedThreadId;
        }, () => throw new Exception());
        if (result.GetAwaiter().GetResult() == caller || Mark.ended != 9) throw new Exception();
    }
}`);
});

test("a ValueTask result is delivered on the publisher loop and native messages are normalized", () => {
    run([...tasks, "async/Host.cs", "async/Imports.cs", "async/Publication.cs",
        "storage/TextBlock.cs", "storage/Allocation.cs", "text/Text.cs", "text/Boundary.cs"], String.raw`using System;
using System.Threading.Tasks;
namespace Tsonic.Generated;
static class Probe {
    static void Main() {
        Host.Run(async () => {
            int owner = Environment.CurrentManagedThreadId;
            var source = new TaskCompletionSource<int>(TaskCreationOptions.RunContinuationsAsynchronously);
            var job = Job<int,PlainItems<int>>.Import(new ValueTask<int>(source.Task), static x => x, true);
            var result = job.Publish(x => {
                if (owner != Environment.CurrentManagedThreadId) throw new Exception("wrong thread");
                return x + 1;
            });
            if (result.IsCompleted) throw new Exception("early");
            source.SetResult(8);
            if (await result != 9) throw new Exception("wrong result");
            var bad = Task.FromException<int>(new ArgumentException("bad\ud800"));
            var failed = Job<int,PlainItems<int>>.Import(bad, static x => x, true);
            try { await failed.Publish(static x => x); throw new Exception("no failure"); }
            catch (Fault e) when (e.Message == "bad\ufffd") {}
        });
    }
}`);
});

test("private catalog separates signed from unsigned extension and keeps negative zero", () => {
    run(["../../platform/wide.cs", "../../platform/ieee.cs"], `using System;
using static frontend_platform_ieee;
using static frontend_platform_wide;
static class Probe {
    static void Main() {
        using var all = wideWords(uint.MaxValue, uint.MaxValue);
        using var minus = signedWide(all, 64);
        using var bits = unsignedWide(minus, 64);
        if (wideLength(all) != 64 || compareWide(all,bits) != 0) throw new Exception("width");
        if (lowWord(minus) != uint.MaxValue || highWord(minus) != uint.MaxValue) throw new Exception("words");
        if (truncateWide(double.PositiveInfinity) != null) throw new Exception("infinity");
        if (doubleBits(doubleFrom(1UL << 63)) != 1UL << 63) throw new Exception("negative zero");
        if (singleBits(singleFrom(1)) != 1) throw new Exception("smallest single");
    }
}`);
});

test("native owner moves once and native arrays are independent copies", () => {
    run(["storage/Cell.cs", "storage/Foreign.cs", "storage/Allocation.cs", "storage/TextBlock.cs", "Fault.cs",
        "text/Text.cs", "text/TextItems.cs", "text/Boundary.cs", "collections/Items.cs",
        "collections/List.cs", "collections/Fixed.cs", "collections/Slice.cs", "collections/Arrays.cs", "collections/TextArrays.cs"],
    String.raw`using System;
namespace Tsonic.Generated;
static class Messages { public const string Bounds = "bounds", Order = "order"; }
class Probe : IDisposable {
    int calls;
    public void Dispose() => ++calls;
    static void Main() {
        var owner = new Probe();
        var a = Foreign.Create(owner);
        var b = a.Take();
        a.End();
        if (b.As<Probe>() != owner || owner.calls != 0) throw new Exception();
        b.End(); b.End();
        if (owner.calls != 1 || Foreign.Optional(null).HasValue) throw new Exception();
        var next = Foreign.Create(new Probe());
        var received = next.As<Probe>();
        next.Detach();
        next.End();
        if (received.calls != 0) throw new Exception("premature release");
        received.Dispose();
        if (received.calls != 1) throw new Exception("callee release");
        var bytes = new byte[] {7, 1};
        var list = Arrays.Import(bytes);
        bytes[0] = 9;
        if (Arrays.Export(list)[0] != 7) throw new Exception();
        list.End();
        try { TextArrays.Import(["ok", "bad\ud800"]); throw new Exception(); }
        catch (InvalidOperationException) {}
        var texts = TextArrays.Import(["x", "😀"]);
        if (TextArrays.Export(texts)[1] != "😀") throw new Exception();
        texts.End();
    }
}`);
});

test("aligned reference storage survives a move and releases through the matching API", () => {
    run(["storage/Allocation.cs","storage/Object.cs"],`using System;
namespace Tsonic.Generated;
static unsafe class Probe {
    static void Main() {
        foreach (uint alignment in new uint[] {1, 2, 4, 8, 64, 4096}) {
            var value = Owner.Create<ushort>(alignment);
            var next = value.Take();
            value.End();
            fixed (ushort* ptr = &next.Data<ushort>()) {
                if ((nuint)ptr % alignment != 0 || *ptr != 0) throw new Exception();
                *ptr = 7;
            }
            if (next.Data<ushort>() != 7) throw new Exception();
            next.End();
            next.End();
        }
    }
}`);
});

test("a fixed native result validates the extent before importing storage", () => {
    run(["storage/Allocation.cs", "collections/Items.cs", "collections/List.cs", "collections/Fixed.cs", "collections/Slice.cs",
        "collections/Arrays.cs", "Fault.cs"], `using System;
namespace Tsonic.Generated;
static class Messages { public const string Bounds = "bounds", Order = "order"; }
internal static class Probe
{
    public static void Main()
    {
        var item = Arrays.Import(new long[] { 32768, 5, 0, 0 }, 4);
        if (item.Element(1) != 5) throw new Exception();
        item.End();
        try { Arrays.Import(new long[3], 4); }
        catch (InvalidOperationException) { return; }
        throw new Exception("unchecked fixed result");
    }
}`);
});

test("strict UTF-8 windows keep pairs, reject malformed sequences and round trip zero units", () => {
    const files = ["Fault.cs", "storage/Allocation.cs", "storage/TextBlock.cs", "text/Text.cs", "text/Encoding.cs",
        "collections/Items.cs", "collections/Fixed.cs", "collections/Slice.cs", "collections/List.cs"];
    const source = `using System;
using System.Text;
namespace Tsonic.Generated;
static class Messages { internal const string Bounds = "index", Order = "order"; }
class Probe
{
    static void Main()
    {
        foreach (string prefix in new[] { "", "AA", "123456", "1234567", "1234567890123" })
        foreach (string tail in new[] { "", "é", "漢字", "😀", "😀é\\0漢😀" })
        {
            string s = prefix + tail;
            var input = Text.Literal(s);
            var bytes = Text.ToBytes(input);
            if (!bytes.Part().ReadOnlySpan().SequenceEqual(Encoding.UTF8.GetBytes(s))) throw new Exception("encode");
            var decoded = Text.FromBytes(bytes.Part()) ?? throw new Exception("decode");
            var output = Text.ToBytes(decoded);
            if (!output.Part().ReadOnlySpan().SequenceEqual(bytes.Part().ReadOnlySpan())) throw new Exception("roundtrip");
            output.End();
            decoded.End();
            bytes.End();
        }
        foreach (var invalid in new byte[][] { [0xc0, 0x80], [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80], [0xf0, 0x90, 0x80] })
        {
            var bytes = ListBlock<byte, PlainItems<byte>>.Create((uint)invalid.Length + 6);
            invalid.CopyTo(bytes.Part(6, 7).Span());
            if (Text.FromBytes(bytes.Part()) != null) throw new Exception("malformed");
            bytes.End();
        }
    }
}`;
    run(files, source);
    run(files, source, {
        "text/Text.cs": ["const uint max = int.MaxValue / 3;", "const uint max = 7;"],
        "text/Encoding.cs": ["Math.Min(size - next, int.MaxValue)", "Math.Min(size - next, 7u)"],
    });
});
