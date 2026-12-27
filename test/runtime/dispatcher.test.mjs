import test from "node:test";
import { run, tasks } from "./probe.mjs";

test("provider continuations stay on the owning thread and end registration releases late work", () => {
    run(tasks, `using System;
using System.Threading;
namespace Tsonic.Generated;
static class Probe {
    static void Main() {
        var saved = new SynchronizationContext();
        SynchronizationContext.SetSynchronizationContext(saved);
        var thread = Environment.CurrentManagedThreadId;
        var count = 0;
        var ended = 0;
        var refused = false;
        SynchronizationContext context = null!;
        Loop.Run(() => {
            context = SynchronizationContext.Current!;
            if (context == saved || context.CreateCopy() != context) throw new Exception("installation");
            var token = (CancellationToken)((IServiceProvider)context).GetService(typeof(CancellationToken))!;
            token.Register(() => {
                if (Environment.CurrentManagedThreadId != thread) throw new Exception("foreign disposal");
                ended++;
            });
            context.Send(_ => count++, null);
            var idle = (Func<long>)((IServiceProvider)context).GetService(typeof(Func<long>))!;
            if (idle() != 0) throw new Exception("initial idle");
            context.OperationStarted();
            new Thread(() => {
                Thread.Sleep(50);
                try { context.Send(_ => count++, null); }
                catch (NotSupportedException) { refused = true; }
                context.Post(_ => {
                    if (idle() <= 0) throw new Exception("no wait recorded");
                    if (Environment.CurrentManagedThreadId != thread || ended != 0) throw new Exception("foreign post");
                    count++;
                }, null);
                context.OperationCompleted();
            }).Start();
        });
        context.Post(_ => throw new Exception("late"), null);
        if (count != 2 || !refused || ended != 1 || SynchronizationContext.Current != saved)
            throw new Exception("lost work");
        try {
            Loop.Run(() => {
                context = SynchronizationContext.Current!;
                context.Post(_ => throw new Exception("after failure"), null);
                throw new ArgumentException();
            });
        } catch (ArgumentException) {}
        if (SynchronizationContext.Current != saved) throw new Exception("restore");
    }
}`);
});

test("program lifecycle reopens idle work, closes once and reports failures", () => {
    run(tasks, `using System;
using System.Threading;
using Register = System.Action<System.Action,System.Action,System.Func<System.Exception,bool>,System.Func<System.Exception,bool>>;
namespace Tsonic.Generated;
static class Probe {
    static Register Install => (Register)Loop.Current.GetService(typeof(Register))!;
    static void Main() {
        string trace = "";
        int code = Loop.MainProgram(() => {
            var loop = Loop.Current;
            var token = (CancellationToken)loop.GetService(typeof(CancellationToken))!;
            token.Register(() => trace += "c");
            Install(() => {
                trace += "b";
                if (trace == "b") loop.Post(_ => trace += "w", null);
            }, () => { trace += "e"; loop.Post(_ => trace += "x", null); }, _ => false, _ => false);
            try { Install(() => {}, () => {}, _ => false, _ => false); throw new Exception(); }
            catch (InvalidOperationException e) when (e.Message.Contains("already registered")) {}
            Environment.ExitCode = 13;
        });
        if (trace != "bwbec" || code != 13) throw new Exception(trace);
        Environment.ExitCode = 0;
        trace = "";
        Loop.Run(() => {
            Install(() => trace += "b", () => trace += "e", _ => {trace += "u"; return true;},
                _ => {trace += "r"; return false;});
            Loop.Current.Reject(new Fault("rejected"));
        });
        if (trace != "rube") throw new Exception(trace);
        if (Loop.MainProgram(() => { throw new Fault("no handler"); }) != 1) throw new Exception();
        if (Loop.MainProgram(() => {
            Install(() => {}, () => {}, _ => throw new Fault("handler"), _ => false);
            throw new Fault("initial");
        }) != 1) throw new Exception();
        Environment.ExitCode = 0;
    }
}`);
});

test("idle snapshots drain posted failures without following a repeating timer forever", () => {
    run(tasks, `using System;
using System.Threading;
namespace Tsonic.Generated;
static class Probe {
    static void Main() {
        int count = 0;
        Loop.Run(() => {
            var loop = Loop.Current;
            void Tick(object? _) {
                if (++count > 3) throw new Exception("timer extended program");
                loop.Post(Tick, null);
            }
            loop.Post(Tick, null);
        });
        if (count != 1) throw new Exception("lost admitted tick");
        if (Loop.MainProgram(() => Loop.Current.Post(_ => throw new Exception("report"), null)) != 1)
            throw new Exception("lost report");
    }
}`);
});

test("a pending entry can be woken without a referenced host operation", () => {
    run(tasks, `using System;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Generated;
static class Probe {
    static void Main() {
        Loop.Run(() => {
            var loop = Loop.Current;
            var source = new TaskCompletionSource<int>();
            using var timer = new Timer(_ => loop.Post(_ => source.SetResult(42), null), null, 15, Timeout.Infinite);
            loop.Join(source.Task);
            if (source.Task.Result != 42) throw new Exception("timer");
        });
    }
}`);
});

test("abandoned native task disposes a late owner once without importing it", () => {
    run([...tasks, "async/Host.cs", "async/Imports.cs", "async/Publication.cs",
        "storage/TextBlock.cs", "storage/Allocation.cs", "text/Text.cs", "text/Boundary.cs"], `using System;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Generated;
sealed class Probe : IDisposable {
    private int calls;
    public void Dispose() => Interlocked.Increment(ref calls);
    static void Main() {
        var source = new TaskCompletionSource<Probe>(TaskCreationOptions.RunContinuationsAsynchronously);
        var value = new Probe();
        Loop.Run(() => {
            var job = Job<int,PlainItems<int>>.Import(source.Task,
                static _ => throw new Exception("import after close"), true, static x => x.Dispose());
            job.End();
        });
        source.SetResult(value);
        if (!SpinWait.SpinUntil(() => Volatile.Read(ref value.calls) != 0, 5000) || value.calls != 1)
            throw new Exception("abandoned owner");
    }
}`);
});

test("an owner ready at close reports its disposal error to the closer exactly once", () => {
    run([...tasks,"async/Host.cs","async/Imports.cs","async/Publication.cs"],`using System;
using System.Threading.Tasks;
namespace Tsonic.Generated;
static class Probe {
    static int calls;
    static void Main() {
        Loop.Run(() => {
            var source = new TaskCompletionSource<int>();
            var job = Job<int,PlainItems<int>>.Import(source.Task, static _ => throw new Exception("import"), false,
                static _ => { calls++; throw new InvalidOperationException("disposal"); });
            source.SetResult(42);
            try { job.End(); throw new Exception("missing close failure"); }
            catch (Fault error) when (error.Message == "disposal") {}
        });
        if (calls != 1) throw new Exception("disposal count " + calls);
    }
}`);
});

test("a disposal error after detachment is reported once by Uncaught", () => {
    run([...tasks,"async/Host.cs","async/Imports.cs","async/Publication.cs"],`using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Generated;
sealed class Probe : StringWriter {
    readonly ManualResetEventSlim printed = new();
    public override void WriteLine(string text, object value) {
        base.WriteLine(text, value);
        printed.Set();
    }
    static void Main() {
        var source = new TaskCompletionSource<int>(TaskCreationOptions.RunContinuationsAsynchronously);
        Loop.Run(() => {
            var job = Job<int,PlainItems<int>>.Import(source.Task, static _ => throw new Exception("import"), false,
                static _ => throw new InvalidOperationException("late disposal"));
            job.End();
        });
        var output = new Probe();
        var previous = Console.Error;
        Console.SetError(output);
        try {
            source.SetResult(42);
            if (!output.printed.Wait(5000)) throw new Exception("missing late report");
        } finally { Console.SetError(previous); }
        if (output.ToString() != "Error: late disposal" + Environment.NewLine) throw new Exception(output.ToString());
    }
}`);
});
