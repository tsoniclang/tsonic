import test from "node:test";
import { run, tasks } from "./probe.mjs";

const flow = `using System;
using System.Threading.Tasks;
namespace Tsonic.Generated;

struct Item : ReleaseItem<int>
{
    public static void End(ref int id)
    {
        Probe.trace += id;
        id = 0;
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
            }, _ => {});
        }
        finally { trace += "C"; }
    }

    static async Task<int> Outer(Flow self, Job<int,PlainItems<int>> task)
    {
        try { return await task.Wait(self); }
        catch (Fault) { throw new Exception("caught close failure"); }
        finally { trace += "P"; }
    }

    static void ChildFirstAction()
    {
        var parent = new Execution<int,PlainItems<int>>();
        var child = new Execution<int,PlainItems<int>>();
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
        return await new Native<int>(self, never.Task, () => {}, _ => {});
    }

    static void Depth()
    {
        var leaf = new Execution<int,PlainItems<int>>();
        var current = leaf.Attach(Block(leaf));
        trace = "";
        for (int i = 0; i < 3000; ++i)
        {
            var parent = new Execution<int,PlainItems<int>>();
            current = parent.Attach(Outer(parent, current.Take()));
        }
        current.End();
        if (trace.Length != 3000) throw new Exception("incomplete chain");
    }

    static async Task<Unit> Offer(Producer<int,Item> producer)
    {
        try { await producer.Open(); await producer.Offer(7); }
        finally { trace += "F"; }
        return default;
    }

    static void Occupancy()
    {
        trace = "";
        var first = new Producer<int, Item>();
        var cursor = first.Start(Offer(first));
        cursor.End();
        var second = new Producer<int, Item>();
        cursor = second.Start(Offer(second));
        second.Request();
        try { cursor.End(); throw new Exception(); } catch (Fault e) when (e.Message == "unread") {}
        cursor.End();
        var third = new Producer<int, Item>();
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
        var failed = new Execution<int,Item>().Attach(Task.FromException<int>(new Fault("stored")));
        failed.End();
        failed.End();
        if (trace != "") throw new Exception("ended a missing result");
        var unread = new Execution<int,Item>().Attach(Task.FromResult(9));
        try { unread.End(); throw new Exception("lost end failure"); }
        catch (Fault e) when (e.Message == "unread") {}
        unread.End();
        if (trace != "9") throw new Exception(trace);
    }

    static void Main() => Loop.Run(() => { ChildFirstAction(); Depth(); Occupancy(); Completed(); });
}`;

const requests = `using System;
using System.Threading.Tasks;
namespace Tsonic.Generated;

class Probe
{
    static async Task<Unit> Block(Producer<int,PlainItems<int>> producer)
    {
        await producer.Open();
        try
        {
            var never = new TaskCompletionSource<int>();
            await new Native<int>(producer, never.Task, () => {}, _ => {});
        }
        finally { throw new Fault("closer"); }
    }

    static void Main() => Loop.Run(() => {
        var producer = new Producer<int,PlainItems<int>>();
        var cursor = producer.Start(Block(producer));
        var values = cursor.Project(source =>
            new PublishedAsyncValues<int,PlainItems<int>,int>(source, i => i)).GetAsyncEnumerator();
        var pending = values.MoveNextAsync();
        if (pending.IsCompleted) throw new Exception();
        try { values.DisposeAsync().GetAwaiter().GetResult(); throw new Exception("missing close error"); }
        catch (Fault e) when (e.Message == "closer") {}
        if (!pending.IsCompletedSuccessfully || pending.Result) throw new Exception("request did not exhaust");
        values.DisposeAsync().GetAwaiter().GetResult();
        cursor.End();
    });
}`;

const shutdown = `using System;
using System.IO;
using System.Threading.Tasks;
using Register = System.Action<System.Action,System.Action,System.Func<System.Exception,bool>,System.Func<System.Exception,bool>>;
namespace Tsonic.Generated;

class Probe
{
    static int ends;
    struct Result : ReleaseItem<int>
    {
        public static void End(ref int n)
        {
            ++ends;
            if (n == 1) Start(2);
            if (n == 3) throw new Fault("result");
        }
    }
    static void Start(int n) => new Execution<int,Result>().Attach(Task.FromResult(n)).Background();
    static void Install(Action last, Func<Exception,bool> listener) =>
        ((Register)Loop.Current.GetService(typeof(Register))!)(() => {}, last, listener, _ => false);
    static void Failed(Action entry, string text)
    {
        var stream = new StringWriter();
        var saved = Console.Error;
        Console.SetError(stream);
        try
        {
            int status = Loop.MainProgram(entry);
            if (status != 1 || stream.ToString() != "Error: " + text + Environment.NewLine)
                throw new Exception(status + " " + stream);
        }
        finally { Console.SetError(saved); Environment.ExitCode = 0; }
    }
    static void Main()
    {
        Failed(() => Start(3), "result");
        Failed(() => { Install(() => {}, _ => throw new Fault("handler")); throw new Fault("first"); }, "handler");
        Failed(() => new Execution<int,Result>().Attach(Task.FromException<int>(new Fault("background"))).Background(), "background");
        ends = 0;
        Loop.Run(() => Install(() => Start(1), _ => false));
        if (ends != 2) throw new Exception("jobs started by handler end");
        Failed(() => Install(() => Start(3), _ => false), "result");
        int offers = 0;
        Loop.Run(() => Install(() => {
            Loop.Current.Post(_ => throw new Fault("posted"), null);
            Start(2);
        }, error => { ++offers; return error.Message == "posted"; }));
        if (offers != 1) throw new Exception("dropped late listener");
    }
}`;

const sequences = [...tasks, "async/Sequence.cs", "async/AsyncSequence.cs"];
test("close claims each frame before its outstanding work and consumes only unread yields", () => run(sequences, flow));
test("disposal gives the request exhaustion and the closer its error", () => run(sequences, requests));
test("background failures, failing listeners and work from handler ends use the program result", () => run(tasks, shutdown));

const listeners = `using System;
using System.IO;
using System.Threading.Tasks;
using Register = System.Action<System.Action,System.Action,System.Func<System.Exception,bool>,System.Func<System.Exception,bool>>;
namespace Tsonic.Generated;

class Probe
{
    static string trace = "";

    static async Task<int> Save(Flow self, Task<int> signal)
    {
        try
        {
            int n = await new Native<int>(self, signal, () => {}, _ => {});
            trace += "save";
            return n;
        }
        finally { trace += self.Interrupted ? "close" : "end"; }
    }

    static void Scenario(bool accept, bool main, bool join)
    {
        var saved = Console.Error;
        var errors = new StringWriter();
        trace = "";
        try
        {
            Console.SetError(errors);
            int status = Loop.MainProgram(() => {
                var loop = Loop.Current;
                if (accept)
                {
                    var install = (Register)loop.GetService(typeof(Register))!;
                    install(() => {}, () => {}, error => { trace += error.Message; return true; }, _ => false);
                }
                var signal = new TaskCompletionSource<int>();
                var frame = new Execution<int,PlainItems<int>>();
                if (!main) new Execution<int,PlainItems<int>>().Attach(Task.FromException<int>(new Fault("fail"))).Background();
                var save = frame.Attach(Save(frame, signal.Task));
                loop.Post(_ => signal.SetResult(5), null);
                if (join) { save.Join(); return; }
                save.Background();
                if (main) throw new Fault("fail");
            });
            if (accept && (status != 0 || trace != "failsaveend" || errors.ToString() != "")) throw new Exception(trace);
            if (!accept && (status != 1 || trace != "close" || errors.ToString() != "Error: fail" + Environment.NewLine))
                throw new Exception(trace + errors);
        }
        finally { Console.SetError(saved); Environment.ExitCode = 0; }
    }

    static void Main()
    {
        foreach (bool accept in new[]{true,false})
        {
            Scenario(accept, false, false);
            Scenario(accept, true, false);
            Scenario(accept, false, true);
        }
    }
}`;

test("accepted main and background failures drain siblings, refusal closes them and a pending main", () => run(tasks, listeners));

const synchronous = `using System;
using System.Collections.Generic;
namespace Tsonic.Generated;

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
    static void Main()
    {
        foreach (string failure in new[] { "", "move", "read", "end", "break" }) Check(failure);
    }
}`;

test("a synchronous CLR request consumes its cursor exactly once on every way out", () => run(sequences, synchronous));

const iterator = `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Tsonic.Generated;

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
            }, _ => {});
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
        var host = new Execution<int,PlainItems<int>>();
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

    static void Main() => Loop.Run(() => {
        Between(false, false);
        Between(true, false);
        Between(true, true);
        Paused(false, false);
        Paused(true, false);
        Paused(false, true);
        Paused(true, true);
    });
}`;

test("native async moves close unopened, unread, read and pending offers exactly once", () => run(sequences, iterator));

const notifications = `using System;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Generated;

class Probe
{
    static Thread owner = Thread.CurrentThread;
    static bool posting;

    static int Convert(int n)
    {
        if (posting || Thread.CurrentThread != owner) throw new Exception("wrong conversion context");
        return n;
    }

    static async Task<int> Series(Flow frame)
    {
        var events = Loop.Current.Events;
        int depth = 0;
        for (int n = 0; n < 100000; ++n)
        {
            var source = new TaskCompletionSource<int>();
            events.Post(() => {
                posting = true;
                source.SetResult(n);
                posting = false;
            });
            if (n % 2 == 0)
            {
                var job = Job<int,PlainItems<int>>.Import(source.Task, Convert, true);
                if (await job.Wait(frame) != n) throw new Exception("typed result");
            }
            else await Job<Unit,PlainItems<Unit>>.Import((Task)source.Task, true).Wait(frame);
            Convert(n);
            if (n == 1) depth = new StackTrace().FrameCount;
            if (n == 99999 && new StackTrace().FrameCount > depth + 4) throw new Exception("stack growth");
        }
        return 1;
    }

    static async Task<int> OtherThread(Flow frame)
    {
        var signal = new TaskCompletionSource<int>();
        var job = Job<int,PlainItems<int>>.Import(signal.Task, Convert, true);
        var worker = new Thread(() => signal.SetResult(37));
        Loop.Current.Events.Post(worker.Start);
        int value = await job.Wait(frame);
        worker.Join();
        if (Convert(value) != 37) throw new Exception("worker result");
        foreach (bool cancel in new[] { false, true })
        {
            var source = new TaskCompletionSource<int>();
            Loop.Current.Events.Post(() => {
                if (cancel) source.SetCanceled();
                else source.SetException(new Exception("failed"));
            });
            try
            {
                if (cancel) await Job<Unit,PlainItems<Unit>>.Import((Task)source.Task, true).Wait(frame);
                else await Job<int,PlainItems<int>>.Import(source.Task, Convert, true).Wait(frame);
                throw new Exception("lost failure");
            }
            catch (Fault error) when (cancel || error.Message == "failed") { Convert(0); }
        }
        return 2;
    }

    static void Main() => Loop.Run(() => {
        owner = Thread.CurrentThread;
        var first = new Execution<int,PlainItems<int>>();
        first.Attach(OtherThread(first)).Join();
        var next = new Execution<int,PlainItems<int>>();
        next.Attach(Series(next)).Join();
    });
}`;

test("typed and void completions resume on the owner outside notification at bounded depth",
    () => run([...tasks, "async/Imports.cs"], notifications));
