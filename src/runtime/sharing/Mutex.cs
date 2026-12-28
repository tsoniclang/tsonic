#nullable enable
using System;
using System.Threading;

namespace Tsonic.Runtime;

internal class Protected<T>(T value, bool cross) : global::Tsonic.Native.Protection where T : struct
{
    internal T Value = value;
    private readonly Lock? gate = cross ? new Lock() : null;
    private int thread;
    private long identity;

    global::Tsonic.Native.WaitSet global::Tsonic.Native.Protection.Condition() => new(ref identity);

    // The condition gate closes the interval between releasing protection
    // and Monitor.Wait. Leave it before reacquiring the mutex.
    void global::Tsonic.Native.Protection.Wait(global::Tsonic.Native.WaitSet condition)
    {
        if (thread != Environment.CurrentManagedThreadId || condition.Identity != Interlocked.Read(ref identity))
            throw new Fault("The condition requires a guard of its own mutex");
        bool released = false;
        try
        {
            lock (condition.Gate)
            {
                Exit();
                released = true;
                Monitor.Wait(condition.Gate);
            }
        }
        finally
        {
            if (released) Reenter();
        }
    }

    private void Reenter()
    {
        ThreadInterruptedException? interruption = null;
        while (true)
        {
            try { gate?.Enter(); break; }
            catch (ThreadInterruptedException error) { interruption ??= error; }
        }
        thread = Environment.CurrentManagedThreadId;
        if (interruption != null) throw interruption;
    }

    internal Guard<T> Enter(uint site)
    {
        if (gate != null)
        {
            if (gate.IsHeldByCurrentThread) throw Fault.At(site, Messages.Reentry);
            gate.Enter();
        }
        else if (thread != 0) throw Fault.At(site, Messages.Reentry);
        thread = Environment.CurrentManagedThreadId;
        return new(this);
    }

    internal void Exit()
    {
        thread = 0;
        gate?.Exit();
    }
}

internal readonly struct Mutex<T> where T : struct
{
    private readonly Protected<T> cell;
    private Mutex(T value, bool cross) => cell = new(value, cross);
    internal static Mutex<T> Create(T value, bool cross) => new(value, cross);
    internal Guard<T> Lock(uint site) => cell.Enter(site);
    internal global::Tsonic.Native.Mutex<T> Borrow() => new(cell);
}

internal struct Mutex<T, Policy> : StoredValue<Mutex<T, Policy>>
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private sealed class Cell(T value, bool cross) : Protected<T>(value, cross)
    {
        internal Count Strong = new();
        internal readonly bool Cross = cross;
    }

    private Cell? cell;

    public static Mutex<T, Policy> Duplicate(Mutex<T, Policy> value) => value.Copy();
    public static void Release(ref Mutex<T, Policy> value) => value.End();
    internal static Mutex<T, Policy> Create(T value, bool cross) => new() { cell = new(value, cross) };
    internal readonly Guard<T> Lock(uint site) => cell!.Enter(site);
    internal readonly global::Tsonic.Native.Mutex<T> Borrow() => new(cell!);

    internal readonly Mutex<T, Policy> Copy()
    {
        if (!cell!.Strong.Keep(cell.Cross)) throw new InvalidOperationException("Copy after last owner");
        return this;
    }

    internal Mutex<T, Policy> Take()
    {
        var previous = this;
        this = default;
        return previous;
    }

    internal void Set(Mutex<T, Policy> next)
    {
        End();
        this = next;
    }

    internal bool BeginLast()
    {
        if (cell != null && cell.Strong.Last(cell.Cross)) return true;
        cell = null;
        return false;
    }

    internal readonly ref T LastValue => ref cell!.Value;

    internal void FinishLast()
    {
        cell!.Value = default;
        cell = null;
    }

    internal void End()
    {
        if (!BeginLast()) return;
        try { Policy.End(ref LastValue); }
        finally { FinishLast(); }
    }
}

internal struct Guard<T> where T : struct
{
    private Protected<T>? state;
    internal Guard(Protected<T> state) => this.state = state;
    internal readonly ref T Data => ref state!.Value;
    internal readonly global::Tsonic.Native.Guard<T> Borrow() => new(state ?? throw new InvalidOperationException("Guard has ended"));

    internal Guard<T> Take()
    {
        var old = this;
        this = default;
        return old;
    }

    internal void Set(Guard<T> next)
    {
        End();
        this = next;
    }

    internal void End()
    {
        var previous = state;
        state = null;
        previous?.Exit();
    }
}
