import test from "node:test";
import { frame, run, tasks } from "./probe.mjs";

test("the 16-bit formats round once including halfway cases", () => {
    run(
        ["numbers/SmallFloat.cs"],
        `using System;
namespace Tsonic.Runtime;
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
}`,
    );
});

test("division, shifts and power use the selected width", () => {
    run(
        ["numbers/Number.cs", "Fault.cs"],
        `namespace Tsonic.Runtime;
static class Messages { internal const string ZeroDivisor = "zero", ShiftRange = "shift", ConversionRange = "range"; }
static class Probe {
    static int Main() {
        if (Number.Divide(int.MinValue, -1, false) != int.MinValue) { return 1; }
        if (Number.Divide(int.MinValue, -1, true) != 0) { return 2; }
        if (Number.Power((byte)2, 7) != 128) { return 3; }
        if (Number.Right((sbyte)-1, 4, true) != 15) { return 4; }
        if (Number.Left((sbyte)64, 1) != sbyte.MinValue || Number.WrappingPower((byte)2, 8) != 0) { return 5; }
        try { Number.Right(1, 32, true); return 6; } catch (Fault e) when (e.Message == "shift") {}
        try { Number.Divide(1, 0, false); return 7; } catch (Fault e) when (e.Message == "zero" && e.Origin == null) {}
        return 0;
    }
}`,
    );
});

test("reserve preserves items and exchange checks both indexes before mutation", () => {
    run(
        [
            "storage/Capacity.cs",
            "collections/Items.cs",
            "collections/List.cs",
            "collections/Fixed.cs",
            "collections/Slice.cs",
            "Fault.cs",
        ],
        `using System;
namespace Tsonic.Runtime;
static class Messages { internal const string Bounds = "index", Order = "order"; }
struct Counting(int value) : IStored<Counting>
{
    private int value = value;
    public static implicit operator Counting(int value) => new(value);
    public static implicit operator int(Counting item) => item.value;
    internal static int Copies;
    public Counting Copy(in Counting item) { ++Copies; return item; }
    public void Release(ref Counting item, object? caller) {}
}
class Probe
{
    static void Main()
    {
        var first = ListBlock<int>.Create(0);
        var second = ListBlock<int>.Create(0);
        if (!first.HasStorage || !first.Part().Range().Equals(Array.Empty<int>().AsMemory()))
            throw new Exception("empty backing");
        first.Add(11);
        second.Add(19);
        if (first.Element(0) != 11 || second.Element(0) != 19) throw new Exception("independent growth");
        first.End();
        second.End();
        foreach (bool from in new[] { false, true })
        {
            var growing = ListBlock<int>.Create(0);
            Memory<int> previous = default;
            int allocations = 0;
            for (int n = 1; n <= 1024; ++n)
            {
                if (from) growing.ResizeFrom((uint)n, n, null);
                else growing.Resize((uint)n, n);
                Memory<int> prefix = growing.Part().Range()[..1];
                if (!prefix.Equals(previous)) ++allocations;
                previous = prefix;
            }
            if (allocations > 11) throw new Exception("non-geometric resize");
            for (uint i = 0; i < 1024; ++i)
                if (growing.Element(i) != i + 1) throw new Exception("lost prefix");
            growing.End();
        }
        ListBlock<int> list = default;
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
        try { list.Exchange(0, 2); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Bounds) {}
        if (list.Element(0) != 4 || list.Count() != 2) throw new Exception();
        try { list.Part(7, 6); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Order) {}
        try { list.Part(7); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Bounds) {}
        try { list.Part(2, 3); throw new Exception(); }
        catch (Fault e) when (e.Message == Messages.Bounds) {}
        if (list.Part(2).Count() != 0) throw new Exception();
        list.Part(1).Element(0) = 6;
        if (list.Remove(1) != 6) throw new Exception();
        list.Resize(10, 8);
        list.Resize(3, 42);
        list.Resize(10, 8);
        for (uint i = 1; i < 10; ++i) if (list.Element(i) != 8) throw new Exception("suffix");
        var counted = ListBlock<Counting>.Filled(2, 1);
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
}`,
    );
});

test("interpolation uses shortest digits at each input width", () => {
    run(
        ["text/Scalars.cs", "text/Format.cs", "numbers/NumberText.cs", "Fault.cs"],
        `using System;
namespace Tsonic.Runtime;
static class Messages { internal const string Order = "order"; }
class Probe
{
    static void Main()
    {
        var text = string.Concat(StringFormat.Of(1000000000000000.25), StringFormat.Of(false), StringFormat.Of(-0.0),
            StringFormat.Of(1e-6), StringFormat.Of(1e21), StringFormat.Of(ulong.MaxValue), StringFormat.Brain(0x3dcd),
            StringFormat.Of(double.Epsilon));
        if (text != "1000000000000000.2false-00.0000011e+21184467440737095516150.15e-324")
            throw new Exception();
    }
}`,
    );
});

test("failing value release retains replacement and visits every sibling", () => {
    run(
        [
            "storage/Capacity.cs",
            "collections/Items.cs",
            "collections/List.cs",
            "collections/Fixed.cs",
            "collections/Slice.cs",
            "Fault.cs",
        ],
        `using System;
namespace Tsonic.Runtime;
static class Messages { internal const string Key="key", Bounds="bounds", Order="order"; }
struct Failing(int value) : IStored<Failing>
{
    private int value = value;
    public static implicit operator Failing(int value) => new(value);
    public static implicit operator int(Failing item) => item.value;
    public Failing Copy(in Failing item) => throw new InvalidOperationException("Copy of a value that only moves");
    internal static int order;
    public void Release(ref Failing item, object? caller) {
        int id = item; item = 0; order = order * 10 + id;
        throw new Fault(id.ToString());
    }
}
class Program {
    static void Main() {
        try { ListBlock<Failing>.Filled(0, 7); throw new Exception("missing seed release"); }
        catch (Fault e) when (e.Message == "7") {}
        if (Failing.order != 7) throw new Exception("seed released twice");
        Failing.order = 0;
        ListBlock<Failing> list = default;
        list.Add(1); list.Add(2);
        list.Reserve(256);
        if (Failing.order != 0) throw new Exception();
        try { list.Clear(); throw new Exception(); }
        catch (Fault e) when (e.Message == "1") {}
        if (list.Count() != 0 || Failing.order != 21) throw new Exception();
        list.End();
    }
}`,
    );
});

test("closing a pending chain bypasses catches and owns a queued native result", () => {
    run(
        tasks,
        `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe {
    static int order;
    static async Task<int> Inner(Flow self, Task<int> source) {
        try { return await new Native<int>(self, source, () => throw new Exception(), n => order = n, static error => throw error); }
        catch (Fault) { throw new Exception(); }
        finally { order = order * 10 + 2; }
    }
    static async Task<int> Outer(Flow self, Job<int> job) {
        try { return await job.Wait(self); }
        finally { order = order * 10 + 3; }
    }
    static void Main() {
        var source = new TaskCompletionSource<int>();
        var inner = new Execution<int>();
        var outer = new Execution<int>();
        var job = outer.Attach(Outer(outer, inner.Attach(Inner(inner, source.Task))));
        source.SetResult(1);
        job.End();
        if (order != 123) throw new Exception();
        job.End();
        if (order != 123) { throw new Exception(); }
    }
}`,
    );
});

test("a cursor holds its unopened inputs and disposes only the parked producer", () => {
    run(
        [...tasks, "async/Sequence.cs", "async/AsyncSequence.cs"],
        `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe {
    static int order;
    sealed class Direct : Iterator<int> {
        protected override IEnumerator<int> Produce() {
            if (Interrupted) { order = 1; yield break; }
            try { yield return 3; throw new Exception(); }
            finally { order = order * 10 + 2; }
        }
    }
    sealed class Protected : Producer<int> {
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
    static void Main() {
        var unopened = new Direct().Start();
        unopened.End();
        One(new Direct().Start());
        var producer = new Protected();
        One(producer.Start(producer.Execute()));
        if (order != 123) throw new Exception();
    }
}`,
    );
});

test("a worker completes its background result before handing back the join result", () => {
    run(
        [...tasks, "sharing/Entry.cs"],
        `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe {
    struct Mark(int value) : IStored<Mark>
    {
        private int value = value;
        public static implicit operator Mark(int value) => new(value);
        public static implicit operator int(Mark item) => item.value;
        public Mark Copy(in Mark item) => throw new InvalidOperationException();
        internal static int ended;
        public void Release(ref Mark item, object? caller) => ended = item;
    }
    static void Main() {
        var caller = Environment.CurrentManagedThreadId;
        var result = Dedicated<int>.Start(() => {
            var work = new Execution<Mark>();
            var driver = new FrameProbe();
            work.Attach(Task.FromResult<Mark>(9)).Background(driver.Admit);
            if (driver.Independent || driver.Active.Poll() != true) { throw new Exception("background"); }
            driver.Active.End();
            return Environment.CurrentManagedThreadId;
        }, () => {}, static error => throw error);
        if (result.Join() == caller || Mark.ended != 9) throw new Exception();
    }
}` + frame,
    );
});

test("a ValueTask result is delivered on the publisher loop and native messages are normalized", () => {
    run(
        [...tasks, "async/Imports.cs", "async/Publication.cs", "text/Scalars.cs", "text/Boundary.cs"],
        String.raw`using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe {
    static void Main() {
        {
            var driver = new FrameProbe();
            int owner = Environment.CurrentManagedThreadId;
            var source = new TaskCompletionSource<int>(TaskCreationOptions.RunContinuationsAsynchronously);
            var job = Job<int>.Import(new ValueTask<int>(source.Task), static x => x, true);
            var result = job.Publish(driver.Admit, x => {
                if (owner != Environment.CurrentManagedThreadId) throw new Exception("wrong thread");
                return x + 1;
            });
            if (result.IsCompleted) throw new Exception("early");
            if (driver.Active.Poll() != null || !driver.Independent) { throw new Exception("no producer"); }
            source.SetResult(8);
            if (!driver.Signal.WaitOne(5000) || driver.Active.Poll() != true) { throw new Exception("wake"); }
            driver.Active.End();
            if (result.Result != 9) { throw new Exception("wrong result"); }
            var bad = Task.FromException<int>(new ArgumentException("bad\ud800"));
            var failed = Job<int>.Import(bad, static x => x, true);
            var rejection = failed.Publish(driver.Admit, static x => x);
            if (driver.Active.Poll() != true) { throw new Exception("ready"); }
            driver.Active.End();
            try { rejection.GetAwaiter().GetResult(); throw new Exception("no failure"); }
            catch (Fault e) when (e.Message == "bad\ufffd") {}
        }
    }
}` + frame,
    );
});

test("native owner moves once and native arrays are independent copies", () => {
    run(
        [
            "storage/Loan.cs",
            "storage/Foreign.cs",
            "storage/Capacity.cs",
            "Fault.cs",
            "text/Scalars.cs",
            "text/Boundary.cs",
            "collections/Items.cs",
            "collections/List.cs",
            "collections/Fixed.cs",
            "collections/Slice.cs",
            "collections/Arrays.cs",
            "collections/TextArrays.cs",
        ],
        String.raw`using System;
namespace Tsonic.Runtime;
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
        var list = ListBlock<byte>.Adopt(Arrays.Copy(bytes));
        bytes[0] = 9;
        if (Arrays.Export(list)[0] != 7) throw new Exception();
        list.End();
        try { TextArrays.Copy(["ok", "bad\ud800"]); throw new Exception(); }
        catch (InvalidOperationException) {}
        var texts = ListBlock<string>.Adopt(TextArrays.Copy(["x", "😀"]));
        if (TextArrays.Export(texts)[1] != "😀") throw new Exception();
        texts.End();
    }
}`,
    );
});

test("a managed owner preserves its reference and loan across movement and collection", () => {
    run(
        ["storage/Loan.cs"],
        `using System;
namespace Tsonic.Runtime;
static class Probe {
    static void Main() {
        var value = Owner.Create<ushort>();
        var loan = value.Place<ushort>();
        var next = value.Take();
        value.End();
        if (value.Identity != null || next.Data<ushort>() != 0) { throw new Exception("move"); }
        loan.Value = 7;
        GC.Collect(2, GCCollectionMode.Forced, true, true);
        if (next.Data<ushort>() != 7) { throw new Exception("lost reference"); }
        next.Data<ushort>() = 8;
        if (loan.Value != 8) { throw new Exception("lost loan"); }
        next.End();
        next.End();
        if (next.Identity != null) { throw new Exception("retained reference"); }
    }
}`,
    );
});

test("a fixed native result validates the extent before importing storage", () => {
    run(
        [
            "storage/Capacity.cs",
            "collections/Items.cs",
            "collections/List.cs",
            "collections/Fixed.cs",
            "collections/Slice.cs",
            "collections/Arrays.cs",
            "Fault.cs",
        ],
        `using System;
namespace Tsonic.Runtime;
static class Messages { public const string Bounds = "bounds", Order = "order"; }
internal static class Probe
{
    public static void Main()
    {
        var item = ListBlock<long>.Adopt(Arrays.Copy(new long[] { 32768, 5, 0, 0 }, 4));
        if (item.Element(1) != 5) throw new Exception();
        item.End();
        try { Arrays.Copy(new long[3], 4); }
        catch (InvalidOperationException) { return; }
        throw new Exception("unchecked fixed result");
    }
}`,
    );
});

test("word operations retain a plain native address and wrap at the declared width", () => {
    run(
        ["storage/Word.cs"],
        `using System.Threading;
namespace Tsonic.Runtime;
static class Probe {
    static int Main() {
        var pointer = new Word<nint>((nint)3);
        if (Interlocked.CompareExchange(ref pointer.Value, (nint)9, (nint)7) != 3 || pointer.Value != 3) { return 1; }
        if (Interlocked.CompareExchange(ref pointer.Value, (nint)9, (nint)3) != 3 || pointer.Value != 9) { return 2; }
        var narrow = new Word<byte>(255);
        if (Word.FetchAdd(ref narrow.Value, (byte)1) != 255 || narrow.Value != 0) { return 3; }
        var small = new Word<short>(short.MaxValue);
        if (Word.FetchAdd(ref small.Value, (short)1) != short.MaxValue || small.Value != short.MinValue) { return 4; }
        return 0;
    }
}`,
    );
});

test("floating conversions check the truncated value at each integer boundary without a source location", () => {
    run(
        ["numbers/Number.cs", "Fault.cs"],
        `using System;
using System.Numerics;
namespace Tsonic.Runtime;
static class Messages { internal const string ZeroDivisor = "zero", ShiftRange = "shift", ConversionRange = "range"; }
static class Probe {
    static int calls;
    static double Input(double x) { ++calls; return x; }

    static void Outside<T>(double value) where T : struct, IBinaryInteger<T>, IMinMaxValue<T> {
        int before = calls;
        try { Number.Truncate<T>(Input(value)); }
        catch (Fault failure) when (failure.Origin == null && failure.Message == "range") {
            if (calls == before + 1) return;
        }
        throw new Exception($"Expected a single conversion fault for {typeof(T)} from {value}");
    }

    static void Limits<T>(int bits, bool signed) where T : struct, IBinaryInteger<T>, IMinMaxValue<T> {
        double upper = Math.ScaleB(1, signed ? bits - 1 : bits);
        double lower = signed ? -upper : 0;
        int before = calls;
        if (Number.Truncate<T>(Input(lower)) != T.MinValue || calls != before + 1) throw new Exception("lower");
        double last = double.BitDecrement(upper);
        var expected = T.CreateChecked(new BigInteger(last));
        if (Number.Truncate<T>(last) != expected) throw new Exception("upper");
        if (Number.Truncate<T>(-0.875) != T.Zero || Number.Truncate<T>(1.875) != T.One)
            throw new Exception("fraction");
        if (signed && Number.Truncate<T>(-1.875) != -T.One) throw new Exception("negative fraction");
        if (lower - 0.5 < lower && Number.Truncate<T>(lower - 0.5) != T.MinValue)
            throw new Exception("truncate before comparison");
        Outside<T>(lower - 1 < lower ? lower - 1 : double.BitDecrement(lower));
        Outside<T>(upper);
        Outside<T>(double.BitIncrement(upper));
        Outside<T>(double.NaN);
        Outside<T>(double.NegativeInfinity);
        Outside<T>(double.PositiveInfinity);
    }

    static void Main() {
        Limits<sbyte>(8, true); Limits<byte>(8, false);
        Limits<short>(16, true); Limits<ushort>(16, false);
        Limits<int>(32, true); Limits<uint>(32, false);
        Limits<long>(64, true); Limits<ulong>(64, false);
        Limits<Int128>(128, true); Limits<UInt128>(128, false);
    }
}`,
    );
});
