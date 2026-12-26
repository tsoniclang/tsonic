using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// A frame borrows the original slot. Only the frame buffer moves on growth.
internal unsafe struct Pending
{
    private struct Frame
    {
        internal void* Address;
        internal uint Type;
        internal uint Next;
    }

    private Frame* frames;
    private uint count;
    private uint capacity;

    internal readonly bool More => count != 0;
    internal readonly uint Kind => frames[count - 1].Type;
    internal readonly ref T Data<T>() where T : unmanaged => ref *(T*)frames[count - 1].Address;
    internal uint Advance() => frames[count - 1].Next++;

    internal void Push<T>(uint kind, ref T value) where T : unmanaged
    {
        if (count == capacity) Grow();
        frames[count++] = new Frame { Type = kind, Address = Unsafe.AsPointer(ref value) };
    }

    private void Grow()
    {
        if (capacity == uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        uint next = capacity == 0 ? 16U : capacity > uint.MaxValue / 2 ? uint.MaxValue : capacity * 2;
        Frame* buffer = Allocation.Create<Frame>(next);
        if (count != 0)
        {
            ulong bytes = (ulong)count * (ulong)sizeof(Frame);
            Buffer.MemoryCopy(frames, buffer, bytes, bytes);
            Allocation.Free(frames);
        }
        capacity = next;
        frames = buffer;
    }

    internal void Pop() => --count;

    internal void End()
    {
        Allocation.Free(frames);
        this = default;
    }
}
