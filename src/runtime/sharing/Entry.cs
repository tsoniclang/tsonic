#nullable enable
using System;
using System.Threading;

namespace Tsonic.Runtime;

// LLD 5a. The queue, start failure and an early close compete for
// one operation. Only the claimant can invoke or end its environment.
internal sealed class Entry<T, Policy> where T : struct where Policy : struct, ReleaseItem<T>
{
    private Func<T>? operation;
    private readonly Action end;

    private Entry(Func<T> run, Action release)
    {
        operation = run;
        end = release;
    }

    internal static R Start<R>(Func<T> run, Action end, Func<Func<T>, Action, R> submit)
    {
        var job = new Entry<T, Policy>(run, end);
        try { return submit(job.Run, job.Cancel); }
        catch (Exception error) when (Fault.Capture(error, out var failure))
        {
            try { job.Cancel(); }
            catch (Fault) { /* The start failure wins. */ }
            throw failure;
        }
    }

    private void Cancel()
    {
        if (Interlocked.Exchange(ref operation, null) != null) end();
    }

    private T Run()
    {
        var run = Interlocked.Exchange(ref operation, null) ?? throw new OperationCanceledException();
        bool entered = false, owns = false;
        Fault? jobFailure = null;
        T result = default;
        try
        {
            Loop.Run(() =>
            {
                entered = true;
                // The caller owns a job failure. Do not dispatch it as
                // an uncaught exception of the worker's background loop.
                try { result = run(); owns = true; }
                catch (Exception error) when (Fault.Capture(error, out var body)) { jobFailure = body; }
                try { end(); }
                catch (Exception error) when (Fault.Capture(error, out var cleanup)) { jobFailure ??= cleanup; }
            });
            if (jobFailure != null) throw jobFailure;
            return result;
        }
        catch (Exception error) when (Fault.Capture(error, out var failure))
        {
            try
            {
                if (!entered) end();
                if (owns) Policy.End(ref result);
            }
            catch (Fault) { /* Preserve the failure that abandoned the result. */ }
            throw jobFailure ?? failure;
        }
    }
}

// The thread holds the completion alive until publication. Only the
// handle can join. Neither joining nor releasing an item holds the gate.
internal sealed class Dedicated<T, Policy> : IDisposable
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private readonly Lock gate = new();
    private readonly Thread worker;
    private bool detached, completed;
    private T value;
    private Fault? failure;

    private Dedicated(Func<T> run) => worker = new Thread(() => Publish(run));

    internal static Dedicated<T, Policy> Start(Func<T> run, Action end) =>
        Entry<T, Policy>.Start(run, end, static (invoke, _) =>
        {
            var owner = new Dedicated<T, Policy>(invoke);
            owner.worker.Start();
            return owner;
        });

    internal static Action StartScoped(Func<T> run, Action end) =>
        Entry<T, Policy>.Start(run, end, static (invoke, _) =>
        {
            var owner = new Dedicated<T, Policy>(invoke);
            Action join = owner.JoinScoped;
            owner.worker.Start();
            return join;
        });

    private void Publish(Func<T> run)
    {
        T result = default;
        Fault? error = null;
        try { result = run(); }
        catch (Exception problem) when (Fault.Capture(problem, out var saved)) { error = saved; }
        lock (gate)
        {
            if (!detached)
            {
                value = result;
                failure = error;
                completed = true;
                return;
            }
        }
        if (error == null) Discard(result);
    }

    // A scoped launch cannot detach, including on an interrupted join.
    private void JoinScoped()
    {
        while (true)
        {
            try { worker.Join(); break; }
            catch (ThreadInterruptedException) { }
        }
        Claim();
    }

    internal T Join()
    {
        worker.Join();
        return Claim();
    }

    private T Claim()
    {
        lock (gate)
        {
            if (detached || !completed) throw new InvalidOperationException();
            detached = true;
            if (failure != null) throw failure;
            var result = value;
            value = default;
            return result;
        }
    }

    public void Dispose()
    {
        T result;
        lock (gate)
        {
            if (detached) return;
            detached = true;
            if (!completed || failure != null) return;
            result = value;
            value = default;
        }
        Discard(result);
    }

    private static void Discard(T result)
    {
        try { Policy.End(ref result); }
        catch (Exception error) when (Fault.Capture(error, out var failure)) { Uncaught.Print(failure); }
    }
}
