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

    internal static void Free(void* data) => NativeMemory.Free(data);
}
