#nullable enable
using System;
using System.Collections.Generic;
using System.Runtime.ExceptionServices;
using System.Threading;
using Tsonic.Native;

namespace Tsonic.Platform;

public static class Threads
{
    public static ThreadHandle start(Action job)
    {
        var worker = new ThreadHandle(job);
        worker.Start();
        return worker;
    }

    private static readonly Queue<Action> jobs = new();
    private static int workers;
    private static int idle;

    public static void submit(Action job)
    {
        ArgumentNullException.ThrowIfNull(job);
        lock (jobs)
        {
            if (workers < 4 && jobs.Count >= idle)
            {
                try
                {
                    var worker = new Thread(Work) { IsBackground = true };
                    if (ExecutionContext.IsFlowSuppressed()) worker.Start();
                    else using (ExecutionContext.SuppressFlow()) worker.Start();
                    workers++;
                }
                catch (Exception) when (workers != 0)
                {
                    // An existing worker can still take this job.
                }
            }
            jobs.Enqueue(job);
            Monitor.Pulse(jobs);
        }
    }

    private static Action Take()
    {
        lock (jobs)
        {
            while (jobs.Count == 0)
            {
                idle++;
                try { Monitor.Wait(jobs); }
                finally { idle--; }
            }
            return jobs.Dequeue();
        }
    }

    // LLD §16. The ets job owns completion. Slots belong to the worker.
    private static void Work()
    {
        try
        {
            while (true)
            {
                var job = Take();
                job();
            }
        }
        finally { Loop.endthread(); }
    }

    public static void scope(ScopeBody<Group> body)
    {
        var group = new Group();
        ExceptionDispatchInfo? failure = null;
        // Keep the body failure out of caller filters until every join has run.
        try { body.Invoke(group); }
        catch (Exception error) { failure = ExceptionDispatchInfo.Capture(error); }
        group.Dispose();
        failure?.Throw();
    }
}

public sealed class Group : Owner
{
    private List<Action>? joins = new();

    internal Group() { }

    public void spawn(BoundedJob job)
    {
        var pending = joins ?? throw new ObjectDisposedException(nameof(Group));
        // Reserve before transfer. No allocation may separate start and registration.
        pending.EnsureCapacity(checked(pending.Count + 1));
        pending.Add(job.Start());
    }

    public override void Dispose()
    {
        var pending = joins;
        if (pending is null) return;
        joins = null;
        Exception? first = null;
        foreach (var join in pending)
        {
            try { join(); }
            catch (Exception error) { first ??= error; }
        }
        if (first is not null) ExceptionDispatchInfo.Capture(first).Throw();
    }
}

public sealed class Lock : Owner
{
    private readonly System.Threading.Lock gate = new();
    private static long last;
    internal long Identity { get; private set; }

    // Only the holder of this grant assigns its number, on the first wait.
    internal long Identify()
    {
        if (Identity != 0) return Identity;
        while (true)
        {
            long current = System.Threading.Volatile.Read(ref last);
            long next = checked(current + 1);
            if (System.Threading.Interlocked.CompareExchange(ref last, next, current) == current)
                return Identity = next;
        }
    }

    public Grant enter()
    {
        if (gate.IsHeldByCurrentThread) throw new InvalidOperationException("The lock is already held");
        var grant = new Grant(this);
        gate.Enter();
        return grant;
    }

    internal void Suspend() => gate.Exit();
    internal void Resume() => gate.Enter();
    public override void Dispose() { }
}

public sealed class Grant : Owner
{
    private Lock? owner;
    internal Grant(Lock owner) => this.owner = owner;
    internal Lock Held => owner ?? throw new ObjectDisposedException(nameof(Grant));

    public void leave()
    {
        if (owner is null) return;
        owner.Suspend();
        owner = null;
    }

    public override void Dispose() => leave();
}

// Enrollment and notification share a monitor independent of the grant.
// No waiter holds this monitor while trying to recover its grant.
public sealed class WaitSet : Owner
{
    private readonly object queue = new();

    private long bound;

    public bool wait(ref Grant grant)
    {
        Lock @lock = grant.Held;
        bool released = false;
        try
        {
            lock (queue)
            {
                if (bound == 0) bound = @lock.Identify();
                else if (bound != @lock.Identity) return false;
                @lock.Suspend();
                released = true;
                System.Threading.Monitor.Wait(queue);
                return true;
            }
        }
        finally
        {
            if (released) @lock.Resume();
        }
    }

    public void notifyOne() { lock (queue) System.Threading.Monitor.Pulse(queue); }
    public void notifyAll() { lock (queue) System.Threading.Monitor.PulseAll(queue); }
    public override void Dispose() { }
}

// The completion value belongs to the ets job. A handle retains only
// the thread and its execution failure. Dropping the handle detaches.
public sealed class ThreadHandle : Owner
{
    private System.Threading.Thread? worker;
    private ExceptionDispatchInfo? failure;

    internal ThreadHandle(Action job)
    {
        worker = new System.Threading.Thread(() =>
        {
            try
            {
                try { job(); }
                finally { Loop.endthread(); }
            }
            catch (Exception error) { failure = ExceptionDispatchInfo.Capture(error); }
        }) { IsBackground = true };
    }

    internal void Start() => worker!.Start();

    public void join()
    {
        var thread = System.Threading.Interlocked.Exchange(ref worker, null)
            ?? throw new ObjectDisposedException(nameof(ThreadHandle));
        thread.Join();
        failure?.Throw();
    }

    public override void Dispose() => System.Threading.Interlocked.Exchange(ref worker, null);
}
