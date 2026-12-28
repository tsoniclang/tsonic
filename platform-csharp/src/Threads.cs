#nullable enable
using System;
using System.Collections.Generic;
using System.Runtime.ExceptionServices;
using Tsonic.Native;

namespace Tsonic.Platform;

public static class Threads
{
    public static void scope(ScopeBody<Group> body)
    {
        using var group = new Group();
        body.Invoke(group);
    }

    public static Condition<T> condition<T>(Tsonic.Native.Mutex<T> mutex) => new(mutex.Condition());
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

public sealed class Condition<T> : Owner
{
    private readonly WaitSet waits;

    internal Condition(WaitSet waits) => this.waits = waits;

    public void wait(Guard<T> g) => g.Wait(waits);
    public void signal() => waits.Signal();
    public void signalAll() => waits.SignalAll();
    public override void Dispose() { }
}
