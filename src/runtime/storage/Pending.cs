#nullable enable
using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal interface PendingAction
{
    static abstract void Step(ref Pending pending);
}

// Action is closed at the push site, even for erased environments.
internal static class Work<Action> where Action : struct, PendingAction
{
    internal static void Dispatch(ref Pending pending) => Action.Step(ref pending);

    // The referent stays live until the last use of this loan.
    internal static void Push<T>(ref Pending pending, ref T value) where T : unmanaged { unsafe { pending.Push(&Dispatch, Unsafe.AsPointer(ref value)); } }

    // The referent stays live until the last use of this loan.
    internal static void Run<T>(ref T value) where T : unmanaged { unsafe { Pending.Run(&Dispatch, Unsafe.AsPointer(ref value)); } }
}

// A frame borrows the original slot. Only the frame buffer moves on growth.
internal struct Pending
{
    private struct Frame
    {
        // The referent stays live until the last use of this loan.
        internal unsafe void* Address;
        // The referent stays live until the last use of this loan.
        internal unsafe delegate* managed<ref Pending, void> Action;
        internal uint Next;
    }

    internal Fault? Error;
    // The referent stays live until the last use of this loan.
    private unsafe Frame* frames;
    private uint count;
    private uint capacity;
    private bool allocated;

    // The referent stays live until the last use of this loan.
    internal readonly ref T Data<T>() where T : unmanaged { unsafe { return ref *(T*)frames[count - 1].Address; } }
    // The referent stays live until the last use of this loan.
    internal uint Advance() { unsafe { return frames[count - 1].Next++; } }

    // The referent stays live until the last use of this loan.
    internal unsafe static void Run(delegate* managed<ref Pending, void> step, void* value)
    {
        Frame* local = stackalloc Frame[8];
        Pending pending = new() { frames = local, capacity = 8 };
        pending.Push(step, value);
        try
        {
            while (pending.count != 0)
            {
                var action = pending.frames[pending.count - 1].Action;
                action(ref pending);
            }
        }
        finally { if (pending.allocated) Allocation.Free(pending.frames); }
        if (pending.Error != null) throw pending.Error;
    }

    // The referent stays live until the last use of this loan.
    internal unsafe void Push(delegate* managed<ref Pending, void> action, void* value)
    {
        if (count == capacity) Grow();
        frames[count++] = new Frame { Action = action, Address = value };
    }

    private void Grow()
    {
        if (capacity == uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        uint next = capacity > uint.MaxValue / 2 ? uint.MaxValue : capacity * 2;
        // The referent stays live until the last use of this loan.
        unsafe
        {
            Frame* buffer = Allocation.Create<Frame>(next);
            ulong bytes = (ulong)count * (ulong)sizeof(Frame);
            Buffer.MemoryCopy(frames, buffer, bytes, bytes);
            if (allocated) Allocation.Free(frames);
            allocated = true;
            capacity = next;
            frames = buffer;
        }
    }

    internal void Pop() => --count;
}
