#nullable enable
using System;
using System.Collections.Generic;
using System.Runtime.ExceptionServices;
using System.Threading;
using Tsonic.Native;

namespace Tsonic.Platform;

// The scope supplies a key for the *source* type pair. CLR element
// representations alone need not distinguish two closed source types.
internal sealed class ScopeSlots : IDisposable
{
    private readonly object gate = new();
    private readonly Dictionary<object, Entry> slots = new();
    private Entry? last;
    private bool closed;

    internal sealed class Entry(object key)
    {
        internal readonly object Key = key;
        internal int Initializer = Environment.CurrentManagedThreadId;
        internal object? Identity;
        internal Action? End;
        internal Entry? Prior;
    }

    internal Reservation<H, T> Reserve<H, T>(object key)
    {
        lock (gate)
        {
            while (true)
            {
                ObjectDisposedException.ThrowIf(closed, this);
                if (!slots.TryGetValue(key, out var entry))
                {
                    var vacant = new Entry(key);
                    var reservation = new Reservation<H, T>(this, vacant);
                    slots.Add(key, vacant);
                    return reservation;
                }
                if (entry.Identity is Allocation<H, T> value)
                    return new Reservation<H, T>(value);
                if (entry.Initializer == Environment.CurrentManagedThreadId)
                    throw new InvalidOperationException("Recursive slot initialization");
                Monitor.Wait(gate);
            }
        }
    }

    internal void Publish(Entry slot, object identity, Action retire)
    {
        lock (gate)
        {
            slot.Identity = identity;
            slot.Initializer = 0;
            slot.End = retire;
            slot.Prior = last;
            last = slot;
            Monitor.PulseAll(gate);
        }
    }

    internal void Rollback(Entry entry)
    {
        lock (gate)
        {
            slots.Remove(entry.Key);
            Monitor.PulseAll(gate);
        }
    }

    // The owner drains admitted work before closing the scope. No
    // registry lock is held while user code releases an allocation.
    public void Dispose()
    {
        Entry? pending;
        lock (gate)
        {
            if (closed) return;
            closed = true;
            pending = last;
            last = null;
            slots.Clear();
            Monitor.PulseAll(gate);
        }
        Exception? failure = null;
        while (pending != null)
        {
            try { pending.End!(); }
            catch (Exception error) { failure = error; }
            pending = pending.Prior;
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
