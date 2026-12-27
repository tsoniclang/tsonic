using System;
using System.Runtime.InteropServices;

// Native half of @tsonic/memory. An unfilled result crosses by ownership.
// The shared declaration supplies the caller's initialization condition.
public static unsafe class index
{
    public static (nint, uint) listMemory<T>(uint count, byte kind) where T : unmanaged =>
        Reserve<T>(count);

    public static (nint, uint) arrayMemory<T>(uint count, byte kind, uint extent) where T : unmanaged
    {
        if (count != extent) throw new InvalidOperationException("Inconsistent array extent");
        return Reserve<T>(count);
    }

    private static (nint, uint) Reserve<T>(uint count) where T : unmanaged
    {
        if (count == 0) return (0, 0);
        nuint width = (nuint)sizeof(T);
        if (count > nuint.MaxValue / width) Environment.FailFast("Tsonic storage exhausted");
        try
        {
            void* data = NativeMemory.AllocZeroed(count, width);
            if (data == null) Environment.FailFast("Tsonic storage exhausted");
            return ((nint)data, count);
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }
}
