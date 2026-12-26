using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace Tsonic.Generated;

internal struct Protected<T> where T : unmanaged
{
    internal T Value;
    internal GCHandle<Lock> LockHandle;
    internal int Thread;
    internal readonly Lock Gate => LockHandle.Target!;
}

internal readonly struct ReleaseMutex<T, Policy> : ReleaseItem<Protected<T>>
    where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    public static void End(ref Protected<T> cell)
    {
        try { Policy.End(ref cell.Value); }
        finally { if (cell.LockHandle.IsAllocated) cell.LockHandle.Dispose(); }
    }
}

// The shared owner keeps the native cell at a fixed address. Lock returns
// its address only after exclusive access and the reentry check succeed.
internal struct Mutex<T, Policy> : StoredValue<Mutex<T, Policy>> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    public static Mutex<T, Policy> Duplicate(Mutex<T, Policy> value) => value.Copy();
    public static void Release(ref Mutex<T, Policy> value) => value.End();

    private Shared<Protected<T>, ReleaseMutex<T, Policy>> handle;

    internal static Mutex<T, Policy> Create(T value, bool cross)
    {
        var cell = new Protected<T> { Value = value };
        if (cross) cell.LockHandle = new GCHandle<Lock>(new Lock());
        return new Mutex<T, Policy> { handle = Shared<Protected<T>, ReleaseMutex<T, Policy>>.Create(cell, cross) };
    }

    internal readonly Guard<T> Lock()
    {
        ref var state = ref handle.Data;
        int thread = Environment.CurrentManagedThreadId;
        if (handle.Cross)
        {
            var gate = state.Gate;
            if (gate.IsHeldByCurrentThread) throw new Fault(Messages.Reentry);
            gate.Enter();
        }
        else if (state.Thread != 0) throw new Fault(Messages.Reentry);
        state.Thread = thread;
        // The retained control block has a stable native address.
        unsafe { return new Guard<T>((Protected<T>*)System.Runtime.CompilerServices.Unsafe.AsPointer(ref state)); }
    }

    internal readonly Mutex<T, Policy> Copy() => new() { handle = handle.Copy() };
    internal Mutex<T, Policy> Take() => new() { handle = handle.Take() };
    internal void Set(Mutex<T, Policy> next) => handle.Set(next.handle);
    internal bool BeginLast() => handle.BeginLast();
    internal readonly ref T LastValue => ref handle.LastValue.Value;
    internal void FinishLast()
    {
        ref var state = ref handle.LastValue;
        try { if (state.LockHandle.IsAllocated) state.LockHandle.Dispose(); }
        finally { handle.FinishLast(); }
    }
    internal void End() => handle.End();
}

// The verified loan keeps the mutex alive through End, including Gate.Exit.
// Take transfers that obligation and clears the source. Data cannot outlive it.
internal struct Guard<T> where T : unmanaged
{
    // The retained control block has a stable native address.
    private unsafe Protected<T>* state;
    // The retained control block has a stable native address.
    internal unsafe Guard(Protected<T>* state) => this.state = state;
    // The retained control block has a stable native address.
    internal readonly ref T Data { get { unsafe { return ref state->Value; } } }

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
        // The retained control block has a stable native address.
        unsafe
        {
            var previous = state;
            state = null;
            if (previous == null) return;
            previous->Thread = 0;
            if (previous->LockHandle.IsAllocated) previous->Gate.Exit();
        }
    }
}
