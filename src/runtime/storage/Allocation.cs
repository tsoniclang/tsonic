using System;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Tsonic.Generated;

internal static class Allocation
{
    // CLR spans and collections take a signed count. This is a resource
    // limit even when a provider call translates other exceptions to Fault.
    internal static int Length(uint count)
    {
        if (count > int.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        return (int)count;
    }

    // Each allocation uses its matching native free. Check size arithmetic before entering the allocator.
    internal unsafe static T* Create<T>(nuint count, bool clear = true) where T : unmanaged
    {
        if (count == 0) return null;
        return Allocate<T>(null, count, clear);
    }

    // Growth transfers a live prefix without retaining its elements.
    // The caller fills new slots before making them visible.
    internal unsafe static T* Grow<T>(T* previous, nuint count) where T : unmanaged =>
        Allocate(previous, count, false);

    private unsafe static T* Allocate<T>(T* previous, nuint count, bool clear) where T : unmanaged
    {
        nuint width = (nuint)sizeof(T);
        if (count > nuint.MaxValue / width) Environment.FailFast("Tsonic storage exhausted");
        try
        {
            void* memory = clear ? NativeMemory.AllocZeroed(count, width) : NativeMemory.Realloc(previous, count * width);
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
    internal unsafe static void* Object(nuint bytes, uint requested)
    {
        nuint alignment = requested < 8 ? 8u : requested;
        nuint mask = alignment - 1;
        if (bytes > nuint.MaxValue - mask) Environment.FailFast("Tsonic storage exhausted");
        nuint size = bytes == 0 ? alignment : (bytes + mask) & ~mask;
        try
        {
            void* memory = NativeMemory.AlignedAlloc(size, alignment);
            if (memory == null) Environment.FailFast("Tsonic storage exhausted");
            NativeMemory.Clear(memory, bytes);
            return memory;
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }

    internal unsafe static void FreeObject(void* data) => NativeMemory.AlignedFree(data);
    // Only the final claim needs the native call frame.
    [MethodImpl(MethodImplOptions.NoInlining)]
    internal unsafe static void Free(void* data) => NativeMemory.Free(data);
}
