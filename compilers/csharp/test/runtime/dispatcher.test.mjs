import test from "node:test";
import { frame, run, tasks } from "./probe.mjs";

test("one admission covers every wait, including a wake racing a changed waiting point", () => {
    run(
        [...tasks, "async/Imports.cs", "async/Publication.cs"],
        `using System;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe
{
    static readonly TaskCompletionSource<int> first = new();
    static readonly TaskCompletionSource<int> last = new();
    static readonly FrameProbe driver = new();
    static Action<Fault> deliver;
    static int stops;
    static int steps;
    static readonly int owner = Environment.CurrentManagedThreadId;

    static Binding Install(Action<Fault> notify)
    {
        deliver = notify;
        return Binding.Import(new Action(() => stops++));
    }

    static async Task<int> Run(Flow body)
    {
        int a = await Job<int, PlainItems<int>>.Import(first.Task, static n => n, true).Wait(body);
        if (Environment.CurrentManagedThreadId != owner) { throw new Exception("foreign resume"); }
        steps++;
        await Registration.Start(Install, static token => token.Function<Action>()()).Wait(body);
        steps++;
        int b = await Job<int, PlainItems<int>>.Import(last.Task, static n => n, true).Wait(body);
        return a + b;
    }

    static void Main()
    {
        var context = new SynchronizationContext();
        SynchronizationContext.SetSynchronizationContext(context);
        var body = new Execution<int, PlainItems<int>>();
        var result = body.Attach(Run(body)).Publish(driver.Admit, static n => n);
        var root = driver.Active;
        if (!driver.Independent || root.Poll() != null) { throw new Exception("foreign"); }
        var producer = new Thread(() => first.SetResult(9));
        producer.Start();
        producer.Join();
        if (driver.Wakes != 1 || steps != 0 || root.Poll() != false) { throw new Exception("local"); }
        deliver(null);
        deliver(new Fault("duplicate"));
        if (steps != 1 || driver.Wakes != 2 || root.Poll() != null) { throw new Exception("delivery"); }
        last.SetResult(33);
        if (driver.Wakes != 3 || result.IsCompleted || root.Poll() != true) { throw new Exception("completion"); }
        root.End();
        deliver(null);
        root.Wake.Post();
        if (result.Result != 42 || driver.Admissions != 1 || stops != 0 || steps != 2 || driver.Wakes != 3)
        {
            throw new Exception("retirement");
        }
        if (SynchronizationContext.Current != context) { throw new Exception("changed the host context"); }
    }
}` + frame,
    );
});

test("stop is exclusive with delivery and close invalidates the continuation before cancellation", () => {
    run(
        tasks,
        `using System;
namespace Tsonic.Runtime;
static class Probe
{
    static int cancelled;
    static int released;
    static Action<Fault> deliver;
    sealed class Token : IDisposable
    {
        public void Stop()
        {
            cancelled++;
            deliver(new Fault("late"));
        }
        public void Dispose() { released++; }
    }

    static Binding Install(Action<Fault> notify)
    {
        deliver = notify;
        return Binding.Import(new Action(new Token().Stop));
    }

    static void Main()
    {
        var driver = new FrameProbe();
        for (int i = 0; i < 3; i++)
        {
            var job = Registration.Start(Install, static right => right.Function<Action>()());
            job.Background(driver.Admit);
            var root = driver.Active;
            if (driver.Independent) { throw new Exception("background claim"); }
            if (i == 2) { deliver(new Fault("before first poll")); }
            if (i < 2 && root.Poll() != false) { throw new Exception("local"); }
            if (i == 1)
            {
                deliver(new Fault("first"));
                deliver(new Fault("second"));
            }
            if (i == 2)
            {
                try { root.Poll(); throw new Exception("missing failure"); }
                catch (Fault error) when (error.Message == "before first poll") {}
            }
            root.End();
            root.End();
            deliver(null);
        }
        if (driver.Wakes != 1 || driver.Admissions != 3 || cancelled != 1 || released != 3)
        {
            throw new Exception("stop or delivery ran twice");
        }
    }
}` + frame,
    );
});

test("admission failure and a repeated close release each unread result once", () => {
    run(
        tasks,
        `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
struct Item : ReleaseItem<int>
{
    internal static int Ends;
    public static void End(ref int n) { Ends++; throw new Fault("cleanup"); }
}
static class Probe
{
    static void Main()
    {
        foreach (bool early in new[] { false, true })
        {
            var work = new Execution<int, Item>().Attach(Task.FromResult(7));
            try
            {
                work.Background((root, independent) =>
                {
                    if (early)
                    {
                        try { root.End(); }
                        catch (Fault error) when (error.Message == "cleanup") {}
                    }
                    throw new Fault("admission");
                });
                throw new Exception("missing admission error");
            }
            catch (Fault error) when (error.Message == "admission") {}
            work.End();
        }
        if (Item.Ends != 2) { throw new Exception("unread value"); }
    }
}`,
    );
});

test("a pending publication observes a completed foreign operation even before the initial poll", () => {
    run(
        [...tasks, "async/Imports.cs", "async/Publication.cs"],
        `using System;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe
{
    static void Main()
    {
        var driver = new FrameProbe();
        var source = new TaskCompletionSource<int>();
        var job = Job<int, PlainItems<int>>.Import(source.Task, static n => n, true);
        var result = job.Publish(driver.Admit, static n => n);
        using var done = new ManualResetEventSlim();
        using var timer = new Timer(_ => { source.SetResult(42); done.Set(); }, null, 15, Timeout.Infinite);
        if (!done.Wait(5000) || driver.Active.Poll() != true || result.Result != 42)
        {
            throw new Exception("missed completion");
        }
        driver.Active.End();
    }
}` + frame,
    );
});

test("abandoned native task disposes a late owner once without importing it", () => {
    run(
        [...tasks, "async/Imports.cs"],
        `using System;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
sealed class Probe : IDisposable {
    private int calls;
    public void Dispose() => Interlocked.Increment(ref calls);
    static void Main() {
        var source = new TaskCompletionSource<Probe>(TaskCreationOptions.RunContinuationsAsynchronously);
        var value = new Probe();
        {
            var job = Job<int,PlainItems<int>>.Import(source.Task,
                static _ => throw new Exception("import after close"), true, static x => x.Dispose(), static error => throw error);
            job.End();
        }
        source.SetResult(value);
        if (!SpinWait.SpinUntil(() => Volatile.Read(ref value.calls) != 0, 5000) || value.calls != 1)
            throw new Exception("abandoned owner");
    }
}`,
    );
});

test("an owner ready at close reports its disposal error to the closer exactly once", () => {
    run(
        [...tasks, "async/Imports.cs"],
        `using System;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe {
    static int calls;
    static void Main() {
        {
            var source = new TaskCompletionSource<int>();
            var job = Job<int,PlainItems<int>>.Import(source.Task, static _ => throw new Exception("import"), false,
                static _ => { calls++; throw new InvalidOperationException("disposal"); }, static error => throw error);
            source.SetResult(42);
            try { job.End(); throw new Exception("missing close failure"); }
            catch (Fault error) when (error.Message == "disposal") {}
        }
        if (calls != 1) throw new Exception("disposal count " + calls);
    }
}`,
    );
});

test("a disposal error after detachment is delivered once to the package", () => {
    run(
        [...tasks, "async/Imports.cs"],
        `using System;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Runtime;
static class Probe
{
    static void Main()
    {
        var source = new TaskCompletionSource<int>(TaskCreationOptions.RunContinuationsAsynchronously);
        using var done = new ManualResetEventSlim();
        int reports = 0;
        Fault failure = null;
        var job = Job<int,PlainItems<int>>.Import(source.Task, static _ => throw new Exception("import"), false,
            static _ => throw new InvalidOperationException("late disposal"),
            error => { failure = error; Interlocked.Increment(ref reports); done.Set(); });
        job.End();
        source.SetResult(42);
        if (!done.Wait(5000) || failure?.Message != "late disposal" || reports != 1)
        {
            throw new Exception("missing or repeated late report");
        }
    }
}`,
    );
});
