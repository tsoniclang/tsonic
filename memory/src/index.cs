namespace tsonic.memory;

using System;
using System.Runtime.InteropServices;

public static class index
{
    // The generic ABI can include descriptors. Their null state owns no claim.
    private static (nint, uint) Reserve<T>(uint count) where T : unmanaged
    {
        if (count == 0) return (0, 0);
        unsafe { return ((nint)NativeMemory.AllocZeroed(count, (nuint)sizeof(T)), count); }
    }

    public static (nint, uint) listMemory<T>(uint count, byte kind) where T : unmanaged
    {
        try { return Reserve<T>(count); }
        catch (OutOfMemoryException) { throw new InvalidOperationException("Cannot allocate the list"); }
    }

    public static R arrayMemory<T,R>(uint count, byte kind, uint extent) where T : unmanaged where R : unmanaged
    {
        if (count != extent) throw new InvalidOperationException("Inconsistent array extent");
        if (typeof(R) != typeof((nint, uint))) return default;
        try
        {
            var block = Reserve<T>(count);
            return System.Runtime.CompilerServices.Unsafe.BitCast<(nint, uint), R>(block);
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }
}
