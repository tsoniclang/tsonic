#nullable enable
using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal interface PendingAction
{
    static abstract void Step(ref Pending pending);
}

// Action is closed at the push site, even for erased environments.
internal static unsafe class Work<Action> where Action : struct, PendingAction
{
    internal static void Dispatch(ref Pending pending) => Action.Step(ref pending);

    internal static void Push<T>(ref Pending pending, ref T value) where T : unmanaged =>
        pending.Push(&Dispatch, Unsafe.AsPointer(ref value));

    internal static void Run<T>(ref T value) where T : unmanaged =>
        Pending.Run(&Dispatch, Unsafe.AsPointer(ref value));
}

// A frame borrows the original slot. Only the frame buffer moves on growth.
internal unsafe struct Pending
{
    private struct Frame
    {
        internal void* Address;
        internal delegate* managed<ref Pending, void> Action;
        internal uint Next;
    }

    internal Fault? Error;
    private Frame* frames;
    private uint count;
    private uint capacity;
    private bool allocated;

    internal readonly ref T Data<T>() where T : unmanaged => ref *(T*)frames[count - 1].Address;
    internal uint Advance() => frames[count - 1].Next++;

    internal static void Run(delegate* managed<ref Pending, void> step, void* value)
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

    internal void Push(delegate* managed<ref Pending, void> action, void* value)
    {
        if (count == capacity) Grow();
        frames[count++] = new Frame { Action = action, Address = value };
    }

    private void Grow()
    {
        if (capacity == uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        uint next = capacity > uint.MaxValue / 2 ? uint.MaxValue : capacity * 2;
        Frame* buffer = Allocation.Create<Frame>(next);
        ulong bytes = (ulong)count * (ulong)sizeof(Frame);
        Buffer.MemoryCopy(frames, buffer, bytes, bytes);
        if (allocated) Allocation.Free(frames);
        allocated = true;
        capacity = next;
        frames = buffer;
    }

    internal void Pop() => --count;
}
