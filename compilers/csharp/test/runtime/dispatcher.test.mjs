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
    public bool Called => false;
    internal static int Ends;
    public void Release(ref int n) { Ends++; throw new Fault("cleanup"); }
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
            catch (Fault error) when (error.Message == (early ? "admission" : "cleanup")) {}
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

test("a retained job progresses once, keeps its result and transfers its wake before await", () => {
    run(
        [...tasks, "async/Imports.cs", "async/Publication.cs"],
        `using System;
using System.Threading.Tasks;
using Work = Tsonic.Runtime.Job<int, Tsonic.Runtime.PlainItems<int>>;
namespace Tsonic.Runtime;
static class Probe
{
    static async Task<int> Join(Flow owner, Work task) => 1 + await task.Wait(owner);

    static void Main()
    {
        var driver = new FrameProbe();
        var ready = new Execution<int, PlainItems<int>>().Attach(Task.FromResult(12)).Retain(driver.Admit);
        ready.End();
        if (driver.Admissions != 0) { throw new Exception("inline admission"); }

        var first = new TaskCompletionSource<int>();
        int converted = 0;
        var job = Work.Import(first.Task, n => { converted++; return n; }, true).Retain(driver.Admit);
        var root = driver.Active;
        var moved = job.Take().Retain(driver.Admit);
        if (driver.Admissions != 1 || driver.Independent || root.Poll() != null)
        {
            throw new Exception("duplicate or independent registration");
        }
        first.SetResult(41);
        if (driver.Wakes != 1 || converted != 0 || root.Poll() != true || converted != 1)
        {
            throw new Exception("did not progress before observation");
        }
        root.End();
        var parent = new Execution<int, PlainItems<int>>();
        var answer = parent.Attach(Join(parent, moved.Take())).Publish(driver.Admit, static n => n);
        if (driver.Active.Poll() != true || answer.Result != 42 || driver.Stops != 0 || converted != 1)
        {
            throw new Exception("consumed by driver");
        }
        driver.Active.End();

        var later = new TaskCompletionSource<int>();
        var pending = Work.Import(later.Task, static n => n, true).Retain(driver.Admit);
        var old = driver.Active;
        if (old.Poll() != null) { throw new Exception("first pending poll"); }
        var outer = new Execution<int, PlainItems<int>>();
        var next = outer.Attach(Join(outer, pending.Take())).Publish(driver.Admit, static n => n);
        if (driver.Stops != 1 || driver.Active.Poll() != null) { throw new Exception("no handoff"); }
        old.Wake.Post();
        later.SetResult(8);
        if (driver.Wakes != 2 || driver.Active.Poll() != true || next.Result != 9)
        {
            throw new Exception("wrong wake after handoff");
        }
        driver.Active.End();
    }
}` + frame,
    );
});

test("a retained failure belongs to its owner, including refusal followed by a failing close", () => {
    run(
        [...tasks, "async/Publication.cs"],
        `using System;
namespace Tsonic.Runtime;
static class Probe
{
    static int stops;
    static Action<Fault> deliver;
    static readonly Fault refused = new Fault("refused");
    static readonly Fault release = new Fault("stop");

    static Binding Open(Action<Fault> notify)
    {
        deliver = notify;
        return Binding.Import(new Action(() => { stops++; throw release; }));
    }

    static void Main()
    {
        var driver = new FrameProbe();
        var failed = Registration.Start(Open, static token => token.Function<Action>()()).Retain(driver.Admit);
        if (driver.Active.Poll() != false) { throw new Exception("missing wait"); }
        var fault = new Fault("delivery");
        deliver(fault);
        if (driver.Active.Poll() != true) { throw new Exception("pending after delivery"); }
        driver.Active.End();
        var result = failed.Publish(driver.Admit, static _ => 0);
        if (driver.Active.Poll() != true || result.Exception?.InnerException != fault || stops != 0)
        {
            throw new Exception("failure consumed by polling");
        }
        driver.Active.End();

        var job = Registration.Start(Open, static token => token.Function<Action>()())
            .Retain(static (_, _) => throw refused);
        if (stops != 1) { throw new Exception("admission leak"); }
        deliver(null);
        var answer = job.Retain(driver.Admit).Publish(driver.Admit, static _ => 0);
        if (driver.Admissions != 3 || driver.Active.Poll() != true || answer.Exception?.InnerException != release)
        {
            throw new Exception("lost admission fault");
        }
        driver.Active.End();
        var clean = Registration.Start(static _ => Binding.Import(new Action(() => {})),
            static token => token.Function<Action>()()).Retain(static (_, _) => throw refused);
        var failure = clean.Publish(driver.Admit, static _ => 0);
        if (driver.Active.Poll() != true || failure.Exception?.InnerException != refused)
        {
            throw new Exception("wrong refusal after clean release");
        }
        driver.Active.End();
        var rejected = Registration.Start(Open, static token => token.Function<Action>()());
        try { rejected.Background(static (_, _) => throw refused); throw new Exception("missing failure"); }
        catch (Fault error) when (error == release) {}
        if (stops != 2) { throw new Exception("wrong close count"); }
    }
}` + frame,
    );
});

test("background transfers the package stop right and dropping that right leaves work live", () => {
    run(
        tasks,
        `using System;
namespace Tsonic.Runtime;
static class Probe
{
    static int stops;
    static Action<Fault> deliver;

    static Binding Open(Action<Fault> notify)
    {
        deliver = notify;
        return Binding.Import(new Action(() => stops++));
    }

    static void Main()
    {
        var driver = new FrameProbe();
        var pending = Registration.Start(Open, static token => token.Function<Action>()()).Retain(driver.Admit);
        var retired = driver.Active;
        var stop = pending.Background(driver.Admit).TakeStop();
        retired.Wake.Post();
        if (driver.Admissions != 2 || driver.Stops != 1 || driver.Wakes != 0 || driver.Independent)
        {
            throw new Exception("background did not replace the old root");
        }
        stop.Function<Action>()();
        stop.End();
        driver.Active.End();
        if (driver.Stops != 2 || stops != 1) { throw new Exception("stop lost"); }

        var next = Registration.Start(Open, static token => token.Function<Action>()());
        var unused = next.Background(driver.Admit).TakeStop();
        unused.End();
        if (driver.Active.Poll() != false || stops != 1) { throw new Exception("discard cancelled"); }
        deliver(null);
        if (driver.Active.Poll() != true || driver.Wakes != 1) { throw new Exception("lost completion"); }
        driver.Active.End();
    }
}` + frame,
    );
});
