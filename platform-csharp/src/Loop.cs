#nullable enable
using System;
using System.Collections.Generic;
using System.Runtime.ExceptionServices;
using System.Threading;
using Tsonic.Native;

namespace Tsonic.Platform;

// Only the process table is shared. A detached thread may still acquire
// its own strong claim after the application's start function has exited.
internal static class ProcessSlots
{
    internal sealed class Entry(uint key)
    {
        internal readonly uint Key = key;
        internal readonly int Initializer = Environment.CurrentManagedThreadId;
        internal object? Identity;
    }

    private static readonly Dictionary<uint, Entry> slots = new();

    internal static ProcessReservation<H, T> Reserve<H, T>(uint key)
    {
        lock (slots)
        {
            while (true)
            {
                if (!slots.TryGetValue(key, out var entry))
                {
                    var vacant = new Entry(key);
                    var reservation = new ProcessReservation<H, T>(vacant);
                    slots.Add(key, vacant);
                    return reservation;
                }
                if (entry.Identity != null)
                    return new ProcessReservation<H, T>((Allocation<H, T>)entry.Identity);
                if (entry.Initializer == Environment.CurrentManagedThreadId)
                    throw new InvalidOperationException("Recursive process slot initialization");
                Monitor.Wait(slots);
            }
        }
    }

    internal static void Complete(Entry entry, object? identity)
    {
        lock (slots)
        {
            if (identity is null) slots.Remove(entry.Key);
            else entry.Identity = identity;
            Monitor.PulseAll(slots);
        }
    }
}

// The pending owner rolls back an uncommitted initialization. It never
// owns a published allocation and cannot schedule a process teardown.
public sealed class ProcessReservation<H, T> : Owner
{
    private readonly Allocation<H, T>? value;
    private ProcessSlots.Entry? pending;

    internal ProcessReservation(Allocation<H, T> value) => this.value = value;
    internal ProcessReservation(ProcessSlots.Entry entry) => pending = entry;

    public Allocation<H, T>? current() => value;

    public void publish(Allocation<H, T> id)
    {
        var entry = pending ?? throw new InvalidOperationException("Not a vacant process reservation");
        ProcessSlots.Complete(entry, id);
        pending = null;
    }

    public override void Dispose()
    {
        if (pending == null) return;
        ProcessSlots.Complete(pending, null);
        pending = null;
    }
}

// A thread or executor is confined to one owner. An outstanding
// initialization of the same key can only be recursive.
internal sealed class ScopeSlots : IDisposable
{
    private readonly Dictionary<uint, Entry> slots = new();
    private Entry? last;
    private bool closed;

    internal sealed class Entry(uint key)
    {
        internal readonly uint Key = key;
        internal object? Identity;
        internal Action? End;
        internal Entry? Prior;
    }

    internal Reservation<H, T> Reserve<H, T>(uint key)
    {
        ObjectDisposedException.ThrowIf(closed, this);
        if (slots.TryGetValue(key, out var entry))
        {
            if (entry.Identity == null) throw new InvalidOperationException("Recursive slot initialization");
            return new Reservation<H, T>((Allocation<H, T>)entry.Identity);
        }
        var vacant = new Entry(key);
        var reservation = new Reservation<H, T>(this, vacant);
        slots.Add(key, vacant);
        return reservation;
    }

    internal void Publish(Entry slot, object identity, Action retire)
    {
        ObjectDisposedException.ThrowIf(closed, this);
        slot.Identity = identity;
        slot.End = retire;
        slot.Prior = last;
        last = slot;
    }

    internal void Rollback(Entry entry) => slots.Remove(entry.Key);

    public void Dispose()
    {
        if (closed) return;
        closed = true;
        slots.Clear();
        Exception? failure = null;
        while (last != null)
        {
            var entry = last;
            last = entry.Prior;
            try { entry.End!(); }
            catch (Exception error) { failure ??= error; }
        }
        if (failure != null) ExceptionDispatchInfo.Capture(failure).Throw();
    }
}

public sealed class Reservation<H, T> : Owner
{
    private readonly Allocation<H, T>? value;
    private readonly ScopeSlots.Entry? entry;
    private ScopeSlots? registry;

    internal Reservation(Allocation<H, T> value) => this.value = value;

    internal Reservation(ScopeSlots registry, ScopeSlots.Entry entry)
    {
        this.registry = registry;
        this.entry = entry;
    }

    public Allocation<H, T>? current() => value;

    public void publish(Allocation<H, T> id, Action retire)
    {
        var owner = registry ?? throw new InvalidOperationException("Not a vacant reservation");
        owner.Publish(entry!, id, retire);
        registry = null;
    }

    public override void Dispose()
    {
        registry?.Rollback(entry!);
        registry = null;
    }
}

public static class Loop
{
    [ThreadStatic] private static ScopeSlots? local;

    public static ProcessReservation<H, T> process<H, T>(uint key) => ProcessSlots.Reserve<H, T>(key);
    public static Reservation<H, T> thread<H, T>(uint key) => (local ??= new()).Reserve<H, T>(key);

    public static Reservation<H, T> executor<H, T>(Executor caller, uint key) => caller.Slots.Reserve<H, T>(key);

    public static void endthread()
    {
        try { local?.Dispose(); }
        finally { local = null; }
    }
}

// The driver has the only entry grant. No thread-local state selects
// which executor an invocation sees.
public sealed class Executor : Owner
{
    private readonly int thread = Environment.CurrentManagedThreadId;
    private readonly ScopeSlots slots = new();
    private readonly AutoResetEvent signal = new(false);
    private bool entered;
    private bool running;
    private bool closed;

    private void RequireOwner()
    {
        if (Environment.CurrentManagedThreadId != thread)
            throw new InvalidOperationException("Wrong executor thread");
    }

    internal ScopeSlots Slots
    {
        get
        {
            RequireOwner();
            ObjectDisposedException.ThrowIf(closed, this);
            return slots;
        }
    }

    internal WaitHandle Signal => signal;

    public void wake()
    {
        lock (signal)
        {
            if (!closed) signal.Set();
        }
    }

    public void enter(Action<Executor> body)
    {
        RequireOwner();
        ObjectDisposedException.ThrowIf(closed, this);
        if (entered) throw new InvalidOperationException("Executor already entered");
        entered = running = true;
        try { body(this); }
        finally { running = false; }
    }

    public void close()
    {
        RequireOwner();
        if (running) throw new InvalidOperationException("Executor is running");
        lock (signal)
        {
            if (closed) return;
            closed = true;
        }
        try { slots.Dispose(); }
        finally { signal.Dispose(); }
    }

    public override void Dispose() => close();
}
