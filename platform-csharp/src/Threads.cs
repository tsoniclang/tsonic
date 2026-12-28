#nullable enable
using System;
using System.Collections.Generic;
using System.Runtime.ExceptionServices;
using System.Threading.Tasks;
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

    internal static void Run(Action job)
    {
        Exception? failure = null;
        try { job(); }
        catch (Exception error) { failure = error; throw; }
        finally
        {
            try { Loop.endthread(); }
            catch (Exception) when (failure != null) { /* Preserve the earlier job failure. */ }
        }
    }

    public static void scope(ScopeBody<Group> body)
    {
        using var group = new Group();
        body.Invoke(group);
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

    public bool enter()
    {
        if (gate.IsHeldByCurrentThread) return false;
        gate.Enter();
        return true;
    }

    public void leave() => gate.Exit();
    public override void Dispose() { }
}

// Enrollment and notification share a monitor independent of the grant.
// No waiter holds this monitor while trying to recover its grant.
public sealed class WaitSet : Owner
{
    private readonly object queue = new();

    public void wait(Lock @lock)
    {
        bool released = false;
        try
        {
            lock (queue)
            {
                @lock.leave();
                released = true;
                System.Threading.Monitor.Wait(queue);
            }
        }
        finally
        {
            if (released) @lock.enter();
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
            try { Threads.Run(job); }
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
