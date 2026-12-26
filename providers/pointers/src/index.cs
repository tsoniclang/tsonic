using System;
using System.Runtime.InteropServices;

// These are the operations behind the shared pointer declarations.
// A pointer is an address, never the allocator or a claim on the allocation.
public static unsafe class index
{
    public readonly struct Pointer<T> where T : unmanaged
    {
        internal readonly T* Data;
        internal Pointer(T* data) => Data = data;

        public Pointer<T> offset(long delta) => new(Data + delta);
        public T read() => *Data;
        public void write(T value) => *Data = value;
    }

    public static Pointer<T> pointer<T>((nint Address, uint Count) source) where T : unmanaged =>
        new((T*)source.Address);

    private static nuint Size<T>(uint count) where T : unmanaged
    {
        nuint width = (nuint)sizeof(T);
        if (count > nuint.MaxValue / width) Environment.FailFast("Tsonic storage exhausted");
        return count * width;
    }

    public static Pointer<T> heapAllocate<T>(uint count) where T : unmanaged
    {
        if (count == 0) return default;
        try
        {
            void* address = NativeMemory.Alloc(Size<T>(count));
            if (address == null) Environment.FailFast("Tsonic storage exhausted");
            return new((T*)address);
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }

    public static void freeBlock<T>(Pointer<T> first, uint count) where T : unmanaged =>
        NativeMemory.Free(first.Data);

    public static void copyPrefix<T>(Pointer<T> target, Pointer<T> source, uint count) where T : unmanaged
    {
        if (count != 0) NativeMemory.Copy(source.Data, target.Data, Size<T>(count));
    }

    public static (nint, uint) view<T>(Pointer<T> first, uint count) where T : unmanaged =>
        ((nint)first.Data, count);

    public static (nint, uint) edit<T>(Pointer<T> first, uint start, uint count) where T : unmanaged =>
        ((nint)(first.Data + start), count);
}
