using System;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

internal static unsafe class Allocation
{
    internal static T* Create<T>(nuint count) where T : unmanaged
    {
        if (count == 0) return null;
        nuint width = (nuint)sizeof(T);
        if (count > nuint.MaxValue / width) Environment.FailFast("Tsonic storage exhausted");
        try
        {
            void* memory = NativeMemory.AllocZeroed(count, width);
            if (memory == null) Environment.FailFast("Tsonic storage exhausted");
            return (T*)memory;
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }

    // All Owner allocations use this pair. No alignment flag needs to
    // travel alongside the pointer or be reconstructed from an address.
    internal static T* Object<T>(uint requested) where T : unmanaged
    {
        nuint alignment = requested < 8 ? 8u : requested;
        nuint mask = alignment - 1;
        nuint size = ((nuint)sizeof(T) + mask) & ~mask;
        try
        {
            void* memory = NativeMemory.AlignedAlloc(size, alignment);
            if (memory == null) Environment.FailFast("Tsonic storage exhausted");
            NativeMemory.Clear(memory, (nuint)sizeof(T));
            return (T*)memory;
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }

    internal static void FreeObject(void* data) => NativeMemory.AlignedFree(data);
    internal static void Free(void* data) => NativeMemory.Free(data);
}
