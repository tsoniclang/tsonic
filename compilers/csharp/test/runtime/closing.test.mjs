import test from "node:test";
import { frame, run, tasks, values } from "./probe.mjs";

const flow = `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

struct Item(int value) : IStored<Item>
{
    private int value = value;
    public static implicit operator Item(int value) => new(value);
    public static implicit operator int(Item item) => item.value;
    public Item Copy(in Item item) => throw new InvalidOperationException();
    public void Release(ref Item item, object? caller)
    {
        Probe.trace += item.value;
        item = 0;
        throw new Fault("unread");
    }
}

class Probe
{
    internal static string trace = "";

    static async Task<int> Inner(Flow self, Flow parent, Task<int> never)
    {
        try
        {
            return await new Native<int>(self, never, () => {
                if (parent.Current != null || !parent.Interrupted) throw new Exception("parent still parked");
                trace += "end";
                throw new Fault("child");
            });
        }
        finally { trace += "C"; }
    }

    static async Task<int> Outer(Flow self, Job<int> task)
    {
        try { return await task.Wait(self); }
        catch (Fault) { throw new Exception("caught close failure"); }
        finally { trace += "P"; }
    }

    static void ChildFirstAction()
    {
        var parent = new Execution<int>();
        var child = new Execution<int>();
        var never = new TaskCompletionSource<int>();
        var pending = child.Attach(Inner(child, parent, never.Task));
        var top = parent.Attach(Outer(parent, pending.Take()));
        try { top.End(); throw new Exception(); } catch (Fault e) when (e.Message == "child") {}
        never.SetResult(1);
        top.End();
        if (trace != "endCP") throw new Exception(trace);
    }

    static async Task<int> Block(Flow self)
    {
        var never = new TaskCompletionSource<int>();
        return await new Native<int>(self, never.Task, () => {});
    }

    static void Depth()
    {
        var leaf = new Execution<int>();
        var current = leaf.Attach(Block(leaf));
        trace = "";
        for (int i = 0; i < 3000; ++i)
        {
            var parent = new Execution<int>();
            current = parent.Attach(Outer(parent, current.Take()));
        }
        current.End();
        if (trace.Length != 3000) throw new Exception("incomplete chain");
    }

    static async Task<Unit> Offer(Producer<Item> producer)
    {
        try { await producer.Open(); await producer.Offer(7); }
        finally { trace += "F"; }
        return default;
    }

    static void Occupancy()
    {
        trace = "";
        var first = new Producer<Item>();
        var cursor = first.Start(Offer(first));
        cursor.End();
        var second = new Producer<Item>();
        cursor = second.Start(Offer(second));
        second.Request();
        try { cursor.End(); throw new Exception(); } catch (Fault e) when (e.Message == "unread") {}
        cursor.End();
        var third = new Producer<Item>();
        cursor = third.Start(Offer(third));
        var turn = cursor.Next();
        cursor = turn.Rest;
        if (turn.Item != 7) throw new Exception();
        cursor.End();
        if (trace != "F7FF") throw new Exception(trace);
    }

    static void Completed()
    {
        trace = "";
        var failed = new Execution<Item>().Attach(Task.FromException<Item>(new Fault("stored")));
        failed.End();
        failed.End();
        if (trace != "") throw new Exception("ended a missing result");
        var unread = new Execution<Item>().Attach(Task.FromResult<Item>(9));
        try { unread.End(); throw new Exception("lost end failure"); }
        catch (Fault e) when (e.Message == "unread") {}
        unread.End();
        if (trace != "9") throw new Exception(trace);
    }

    static void Waits()
    {
        var parent = new Execution<int>();
        var ready = new Job<int>[1024];
        for (int i = 0; i < ready.Length; i++)
            ready[i] = new Execution<int>().Attach(Task.FromResult(i));
        if (ready[0].Wait(parent).GetResult() != 0) throw new Exception("warmup");
        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 1; i < ready.Length; i++)
        {
            var completed = ready[i].Wait(parent);
            if (!completed.IsCompleted || completed.GetResult() != i) throw new Exception("ready value");
        }
        if (before != GC.GetAllocatedBytesForCurrentThread() || parent.Current != null)
            throw new Exception("ready wait needed a gate");

        var fault = new Fault("stored");
        var bad = new Execution<int>().Attach(Task.FromException<int>(fault));
        var failed = bad.Wait(parent);
        if (!failed.IsCompleted) throw new Exception("ready failure parked");
        try { failed.GetResult(); throw new Exception("lost failure"); }
        catch (Fault e) when (e == fault) {}

        var source = new TaskCompletionSource<int>();
        var pending = new Execution<int>().Attach(source.Task);
        var wait = pending.Wait(parent);
        var copy = wait;
        if (wait.IsCompleted) throw new Exception("pending");
        source.SetResult(7);
        int resumes = 0;
        wait.UnsafeOnCompleted(() => { resumes++; });
        var gate = parent.Current ?? throw new Exception("missing gate");
        gate.Resume();
        gate.Resume();
        if (resumes != 1 || parent.Current != null || copy.GetResult() != 7)
            throw new Exception("pending wait lost its gate");
    }

    static void LazyOwner()
    {
        Execution<int>? flow = null;
        var child = new Execution<int>();
        var pending = child.Attach(Block(child));
        async Task<int> Run()
        {
            var first = new Job<int>(Task.FromResult(3));
            if (await first.Wait(ref flow) != 3 || flow != null) throw new Exception("eager execution");
            try { return await pending.Wait(ref flow); }
            finally { trace += "P"; }
        }
        trace = "";
        var job = Execution<int>.Start(Run(), flow);
        if (flow?.Current == null) throw new Exception("lost second wait");
        job.End();
        job.End();
        if (trace != "P") throw new Exception(trace);

        var stored = new Job<Item>(Task.FromResult<Item>(5));
        var owned = stored.Retain((_, _) => throw new Exception("ready task scheduled"));
        stored.End();
        try { owned.End(); throw new Exception("lost release failure"); }
        catch (Fault e) when (e.Message == "unread") {}
        owned.End();
        if (trace != "P5") throw new Exception(trace);
        var failed = new Job<Item>(Task.FromException<Item>(new Fault("stored")));
        failed.End();
        if (trace != "P5") throw new Exception("released a missing result");

        var bound = new Job<int>(Task.FromResult(11));
        bool rejected = false;
        var thread = new System.Threading.Thread(() => {
            try { bound.Wait(ref flow); }
            catch (InvalidOperationException) { rejected = true; }
        });
        thread.Start();
        thread.Join();
        if (!rejected || bound.Wait(ref flow).GetResult() != 11) throw new Exception("thread ownership");
    }

    static void Main() { ChildFirstAction(); Depth(); Occupancy(); Completed(); Waits(); LazyOwner(); }
}`;

const requests = `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

class Probe
{
    static async Task<Unit> Block(Producer<int> producer)
    {
        await producer.Open();
        try
        {
            var never = new TaskCompletionSource<int>();
            await new Native<int>(producer, never.Task, () => {});
        }
        finally { throw new Fault("closer"); }
    }

    static void Main() {
        var producer = new Producer<int>();
        var cursor = producer.Start(Block(producer));
        var driver = new FrameProbe();
        var values = cursor.Project(source =>
            new PublishedAsyncValues<int, int>(source, i => i, driver.Admit)).GetAsyncEnumerator();
        var pending = values.MoveNextAsync();
        if (pending.IsCompleted || driver.Active.Poll() != null || !driver.Independent) { throw new Exception(); }
        try { values.DisposeAsync().GetAwaiter().GetResult(); throw new Exception("missing close error"); }
        catch (Fault e) when (e.Message == "closer") {}
        if (!pending.IsCompletedSuccessfully || pending.Result) throw new Exception("request did not exhaust");
        values.DisposeAsync().GetAwaiter().GetResult();
        if (driver.Stops != 1 || driver.Admissions != 1) { throw new Exception("duplicate stop"); }
        cursor.End();
    }
}`;

const shutdown = `using System;
using System.IO;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

class Probe
{
    static int ends;
    struct Result(int value) : IStored<Result>
    {
        private int value = value;
        public static implicit operator Result(int value) => new(value);
        public static implicit operator int(Result item) => item.value;
        public Result Copy(in Result item) => throw new InvalidOperationException();
        public void Release(ref Result item, object? caller)
        {
            int n = item;
            item = 0;
            ++ends;
            if (n == 1) Start(2);
            if (n == 3) throw new Fault("result");
        }
    }
    static FrameProbe driver = new();
    static void Start(int n) => new Execution<Result>().Attach(Task.FromResult<Result>(n)).Background(driver.Admit);
    static void Failed(string text)
    {
        var root = driver.Active;
        try { root.Poll(); throw new Exception("lost failure"); }
        catch (Fault error) when (error.Message == text) {}
        root.End();
        root.End();
    }
    static void Main()
    {
        Start(3);
        Failed("result");
        new Execution<Result>().Attach(Task.FromException<Result>(new Fault("background"))).Background(driver.Admit);
        Failed("background");
        ends = 0;
        Start(1);
        var first = driver.Active;
        if (first.Poll() != true) { throw new Exception("first"); }
        first.End();
        if (driver.Active.Poll() != true) { throw new Exception("second"); }
        driver.Active.End();
        if (driver.Independent || driver.Admissions != 4 || ends != 2) { throw new Exception("jobs started by end"); }
    }
}`;

const sequences = [...tasks, "async/Sequence.cs", "async/AsyncSequence.cs"];
test("close claims each frame before its outstanding work and consumes only unread yields", () => run(sequences, flow));
test("disposal gives the request exhaustion and the closer its error", () => run(sequences, requests + frame));
test("background polls propagate failures and can admit work during release", () => run(tasks, shutdown + frame));

const listeners = `using System;
using System.IO;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

class Probe
{
    static string trace = "";

    static async Task<int> Save(Flow self, Task<int> signal)
    {
        try
        {
            int n = await new Native<int>(self, signal, () => {});
            trace += "save";
            return n;
        }
        finally { trace += self.Interrupted ? "close" : "end"; }
    }

    static void Scenario(bool independent)
    {
        var driver = new FrameProbe();
        var signal = new TaskCompletionSource<int>();
        var body = new Execution<int>();
        var job = body.Attach(Save(body, signal.Task));
        Task<int> result = null;
        if (independent) { result = job.Publish(driver.Admit, static n => n); }
        else { job.Background(driver.Admit); }
        if (driver.Independent != independent || driver.Active.Poll() != null) { throw new Exception("claim"); }
        signal.SetResult(5);
        if (driver.Wakes != 1) { throw new Exception("lost wake"); }
        driver.Active.End();
        driver.Active.End();
        if (result != null && !result.IsCanceled) { throw new Exception("live result"); }
        if (trace != "close") { throw new Exception(trace); }
        trace = "";
    }

    static void Main()
    {
        Scenario(false);
        Scenario(true);
    }
}`;

test("retiring a background or independent root after wake closes without resuming", () =>
    run([...tasks, "async/Publication.cs"], listeners + frame));

const synchronous = `using System;
using System.Collections.Generic;
namespace Tsonic.Runtime;

class Probe(string failure) : IEnumerator<int>
{
    private int requests;
    private int reads;
    private int ends;
    public int Current {
        get {
            ++reads;
            if (failure == "read") throw new Fault("read");
            return 31;
        }
    }
    object System.Collections.IEnumerator.Current => Current;
    public bool MoveNext()
    {
        ++requests;
        if (failure == "move") throw new Fault("move");
        return requests == 1;
    }
    public void Reset() => throw new NotSupportedException();
    public void Dispose()
    {
        ++ends;
        if (failure == "end") throw new Fault("end");
    }

    static void Check(string failure)
    {
        var input = new Probe(failure);
        var cursor = Cursor<int>.Import(input);
        try
        {
            while (true)
            {
                int item;
                bool more = false;
                try { more = cursor.Reader!.Step(out item); }
                finally { if (!more) cursor.End(); }
                if (!more) break;
                if (item != 31 || !cursor.Live) throw new Exception("delivery");
                if (failure == "break") break;
            }
            if (failure is not ("" or "break")) throw new Exception("missing error");
        }
        catch (Fault error) when (error.Message == failure) {}
        if (cursor.Live != (failure == "break")) throw new Exception("ownership");
        cursor.End();
        if (input.ends != 1 || input.reads != (failure == "move" ? 0 : 1) ||
            input.requests != (failure is "" or "end" ? 2 : 1)) throw new Exception("step counts");
    }
    static void NativeLoop(string failure)
    {
        var input = new Probe(failure);
        var cursor = Cursor<int>.Import(input);
        try
        {
            foreach (int item in cursor)
            {
                if (item != 31 || cursor.Live) throw new Exception("foreach delivery");
                if (failure == "break") break;
            }
            if (failure is not ("" or "break")) throw new Exception("missing error");
        }
        catch (Fault error) when (error.Message == failure) {}
        cursor.End();
        if (input.ends != 1 || input.reads != (failure == "move" ? 0 : 1) ||
            input.requests != (failure is "" or "end" ? 2 : 1)) throw new Exception("foreach counts");
    }

    static void Main()
    {
        foreach (string failure in new[] { "", "move", "read", "end", "break" })
        {
            Check(failure);
            NativeLoop(failure);
        }
    }
}`;

test("a synchronous CLR request consumes its cursor exactly once on every way out", () => run(sequences, synchronous));

const iterator = `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

class Probe : AsyncIterator<int>
{
    private readonly TaskCompletionSource<int> answer = new();
    private string trace = "";
    private bool failWait, failEnd;

    protected override async IAsyncEnumerator<int> Produce()
    {
        trace += "I";
        try {
            try { yield return 11; }
            finally { if (Interrupted) trace += "Y"; }
            int next = await new Native<int>(this, answer.Task, () => {
                trace += "W";
                if (failWait) throw new Fault("wait");
            });
            yield return next;
        } finally {
            trace += "E";
            if (failEnd) throw new Fault("end");
        }
    }

    static void Paused(bool wait, bool end)
    {
        var p = new Probe { failWait = wait, failEnd = end };
        var cursor = p.Start();
        var host = new Execution<int>();
        var moves = cursor.Moves!;
        if (!moves.Step(out var item, out bool waiting) || waiting || item != 11) throw new Exception("ready");
        if (moves.Step(out item, out waiting) || !waiting) throw new Exception("pending");
        var pending = new Advance<int>(host, cursor.Take(), moves, moves);
        if (cursor.Live || pending.IsCompleted) throw new Exception("owner");
        var task = host.Attach(Read(pending));
        try { task.End(); if (wait || end) throw new Exception("lost close error"); }
        catch (Fault error) when (error.Message == (end ? "end" : "wait") && (wait || end)) {}
        task.End();
        p.answer.SetResult(29);
        if (p.trace != "IWE") throw new Exception(p.trace);
    }

    static async Task<int> Read(Advance<int> pending) => (await pending).Item;

    static async Task<int> Loop(Flow owner, Cursor<int> cursor, bool stop)
    {
        int total = 0;
        await foreach (int item in cursor.Take().ReadAsync(owner))
        {
            if (cursor.Live) throw new Exception("still owned");
            total += item;
            if (stop) break;
        }
        return total;
    }

    static void NativeLoop(bool stop, bool pending)
    {
        var p = new Probe();
        var host = new Execution<int>();
        if (!pending) p.answer.SetResult(29);
        var result = Loop(host, p.Start(), stop);
        if (pending)
        {
            if (result.IsCompleted || host.Current is not Advance<int>) throw new Exception("gate");
            var job = host.Attach(result);
            job.End();
            job.End();
            p.answer.SetResult(29);
            if (p.trace != "IWE") throw new Exception(p.trace);
            return;
        }
        if (!result.IsCompleted || host.Current != null || result.GetAwaiter().GetResult() != (stop ? 11 : 40))
            throw new Exception("ready result");
        if (p.trace != (stop ? "IYE" : "IE")) throw new Exception(p.trace);
    }

    static void Resumed()
    {
        var p = new Probe();
        var host = new Execution<int>();
        var wake = new Wake();
        var job = host.Attach(Loop(host, p.Start(), false));
        if (host.Poll(wake) == true || host.Current is not Advance<int>)
            throw new Exception("no pending request");
        p.answer.SetResult(29);
        if (host.Poll(wake) != true || host.Current != null || host.Read() != 40)
            throw new Exception("lost current or exhaustion");
        wake.End();
        if (p.trace != "IE") throw new Exception(p.trace);
    }

    static void Between(bool request, bool take)
    {
        var p = new Probe();
        var cursor = p.Start();
        if (request) p.Request();
        if (take && (!p.Read(out int n) || n != 11)) throw new Exception("read");
        cursor.End();
        cursor.End();
        if (p.trace != (request ? "IYE" : "")) throw new Exception(p.trace);
    }

    static void Main() {
        Resumed();
        NativeLoop(true, false);
        NativeLoop(false, false);
        NativeLoop(false, true);
        Between(false, false);
        Between(true, false);
        Between(true, true);
        Paused(false, false);
        Paused(true, false);
        Paused(false, true);
        Paused(true, true);
    }
}`;

test("native async moves resume through exhaustion and close offers exactly once", () => run(sequences, iterator));

const notifications = `using System;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

class Probe
{
    static Thread owner = Thread.CurrentThread;
    static bool posting;
    static Action send;

    static int Convert(int n)
    {
        if (posting || Thread.CurrentThread != owner) throw new Exception("wrong conversion context");
        return n;
    }

    static async Task<int> Series(Flow frame)
    {
        int depth = 0;
        for (int n = 0; n < 100000; ++n)
        {
            var source = new TaskCompletionSource<int>();
            send = () => {
                posting = true;
                source.SetResult(n);
                posting = false;
            };
            if (n % 2 == 0)
            {
                var job = Job<int>.Import(source.Task, Convert, true);
                if (await job.Wait(frame) != n) throw new Exception("typed result");
            }
            else await Job<Unit>.Import((Task)source.Task, true).Wait(frame);
            Convert(n);
            if (n == 1) depth = new StackTrace().FrameCount;
            if (n == 99999 && new StackTrace().FrameCount > depth + 4) throw new Exception("stack growth");
        }
        return 1;
    }

    static async Task<int> OtherThread(Flow frame)
    {
        var signal = new TaskCompletionSource<int>();
        var job = Job<int>.Import(signal.Task, Convert, true);
        var worker = new Thread(() => signal.SetResult(37));
        send = worker.Start;
        int value = await job.Wait(frame);
        worker.Join();
        if (Convert(value) != 37) throw new Exception("worker result");
        foreach (bool cancel in new[] { false, true })
        {
            var source = new TaskCompletionSource<int>();
            send = () => {
                if (cancel) { source.SetCanceled(); }
                else { source.SetException(new Exception("failed")); }
            };
            try
            {
                if (cancel) await Job<Unit>.Import((Task)source.Task, true).Wait(frame);
                else await Job<int>.Import(source.Task, Convert, true).Wait(frame);
                throw new Exception("lost failure");
            }
            catch (Fault error) when (cancel || error.Message == "failed") { Convert(0); }
        }
        return 2;
    }

    static void Check(Func<Flow,Task<int>> action, int expected)
    {
        var driver = new FrameProbe();
        var body = new Execution<int>();
        var result = body.Attach(action(body)).Publish(driver.Admit, Convert);
        while (driver.Active.Poll() != true)
        {
            var post = send ?? throw new Exception("no producer");
            send = null;
            post();
            if (!driver.Signal.WaitOne(5000)) { throw new Exception("lost wake"); }
        }
        driver.Active.End();
        if (driver.Admissions != 1 || result.Result != expected) { throw new Exception("result"); }
    }

    static void Main() {
        owner = Thread.CurrentThread;
        Check(OtherThread, 2);
        Check(Series, 1);
    }
}`;

test("typed and void completions resume on the owner outside notification at bounded depth", () =>
    run([...tasks, "async/Imports.cs", "async/Publication.cs"], notifications + frame));

test("a failed release installs the incoming task and cursor and neither source retains ownership", () => {
    run(
        sequences,
        `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
struct Retire(int value) : IStored<Retire>
{
    private int value = value;
    public static implicit operator Retire(int value) => new(value);
    public static implicit operator int(Retire item) => item.value;
    public Retire Copy(in Retire item) => throw new InvalidOperationException();
    public void Release(ref Retire item, object? caller)
    {
        int n = item;
        item = 0;
        Probe.Trace += n;
        if (n == 1) { throw new Fault("job"); }
    }
}
sealed class Reader(int id) : Source<int>
{
    public Flow Worker => null;
    public void Request() => throw new InvalidOperationException();
    public bool Read(out int n) => throw new InvalidOperationException();
    public void Close()
    {
        Probe.Trace += id;
        if (id == 3) { throw new Fault("cursor"); }
    }
}
static class Probe
{
    internal static string Trace = "";
    static void Main()
    {
        var job = new Execution<Retire>().Attach(Task.FromResult<Retire>(1));
        var next = new Execution<Retire>().Attach(Task.FromResult<Retire>(2));
        try { try { job.End(); } finally { job = next.Take(); } throw new Exception("missing failure"); }
        catch (Fault error) when (error.Message == "job") {}
        next.End();
        if (Trace != "1") { throw new Exception(Trace); }
        job.End();
        job.End();
        var cursor = new Cursor<int>(new Reader(3));
        var replacement = new Cursor<int>(new Reader(4));
        try { try { cursor.End(); } finally { cursor = replacement.Take(); } throw new Exception("missing failure"); }
        catch (Fault error) when (error.Message == "cursor") {}
        if (!cursor.Live || replacement.Live || Trace != "123") { throw new Exception(Trace); }
        replacement.End();
        cursor.End();
        cursor.End();
        if (Trace != "1234") { throw new Exception(Trace); }
    }
}`,
    );
});

test("a failed end keeps its caller for the child on the same work stack", () => {
    run(
        ["Fault.cs", ...values, "storage/Pending.cs"],
        `using System;
namespace Tsonic.Runtime;

sealed record Caller(object Identity);

readonly struct Child : PendingAction
{
    public static void Step(ref Pending pending)
    {
        var caller = pending.Caller<Caller>();
        if (caller.Identity != Probe.Identity || pending.Data<int>() != 42 ||
            pending.Error != Probe.Failure) { throw new Exception("wrong child context"); }
        Probe.Visited++;
        pending.Pop();
    }
}

readonly struct Parent : PendingAction
{
    public static void Step(ref Pending pending)
    {
        if (pending.Advance() == 0)
        {
            try { throw Probe.Failure; }
            catch (Fault error) { pending.Error = error; }
            Work<Child>.Push(ref pending, ref pending.Data<int>());
        }
        else { pending.Pop(); }
    }
}

class Probe
{
    internal static readonly object Identity = new();
    internal static readonly Fault Failure = new("parent");
    internal static int Visited;

    static void Main()
    {
        int value = 42;
        try { Work<Parent>.Run(new Caller(Identity), ref value); throw new Exception("lost failure"); }
        catch (Fault error) when (error == Failure) {}
        if (value != 0 || Visited != 1) { throw new Exception("child was not consumed once"); }
        try { Work<Child>.Run(null, ref value); throw new Exception("missing caller accepted"); }
        catch (InvalidOperationException error) when (error.Message == "Release without its executor") {}
    }
}`,
    );
});

test("an unread result ends with the caller of the owning activation", () => {
    run(
        tasks,
        `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
struct Retire(int value) : IStored<Retire>
{
    private int value = value;
    public static implicit operator Retire(int value) => new(value);
    public static implicit operator int(Retire item) => item.value;
    public Retire Copy(in Retire item) => throw new InvalidOperationException();
    public void Release(ref Retire item, object? caller)
    {
        if (caller != Probe.Owner) { throw new Exception("wrong caller"); }
        Probe.Trace += item.value;
        item = 0;
    }
}
class Probe
{
    internal static readonly object Owner = new();
    internal static string Trace = "";
    static void Main()
    {
        var task = new Execution<Retire>(Owner).Attach(Task.FromResult<Retire>(1));
        var moved = task.Take();
        moved.End();
        task.End();
        new Execution<Retire>(Owner).Attach(Task.FromResult<Retire>(2)).End();
        if (Trace != "12") { throw new Exception(Trace); }
    }
}`,
    );
});

test("sync and async cursor close claim an offer once even if cleanup fails", () => {
    run(
        sequences,
        `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

sealed class Sync : Iterator<int>
{
    protected override IEnumerator<int> Produce()
    {
        if (Interrupted) yield break;
        try { yield return 1; }
        finally { Probe.End(); }
    }
}

sealed class Deferred : AsyncIterator<int>
{
    protected override async IAsyncEnumerator<int> Produce()
    {
        await Task.CompletedTask;
        try { yield return 1; }
        finally { Probe.End(); }
    }
}

sealed class Lazy : AsyncIterator<int>
{
    protected override void CloseUnopened() => Probe.End();
    protected override async IAsyncEnumerator<int> Produce()
    {
        await Task.CompletedTask;
        yield return 42;
    }
}

class Probe
{
    static int count;
    static readonly Fault failure = new("close");

    internal static void End()
    {
        count++;
        throw failure;
    }

    static void Check(Cursor<int> cursor, bool opened)
    {
        count = 0;
        if (opened && (!cursor.MoveNext(out int item) || item != 1)) throw new Exception("missing item");
        try { cursor.End(); if (opened) throw new Exception("lost fault"); }
        catch (Fault error) when (error == failure && opened) {}
        cursor.End();
        if (count != (opened ? 1 : 0)) throw new Exception("wrong end count");
    }

    static void Main()
    {
        Check(new Sync().Start(), false);
        Check(new Sync().Start(), true);
        Check(new Deferred().Start(), false);
        Check(new Deferred().Start(), true);
        count = 0;
        var lazy = new Lazy().Start();
        try { lazy.End(); throw new Exception("missing initial fault"); }
        catch (Fault error) when (error == failure) {}
        lazy.End();
        if (count != 1) throw new Exception("initial close repeated");
    }
}`,
    );
});
