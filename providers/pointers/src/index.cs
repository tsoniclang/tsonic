using System;
using System.Runtime.InteropServices;

// Addresses borrow their storage. The optional operations apply only to
// physical descriptors. They never invoke source cleanup hooks.
public static unsafe class index
{
    public readonly struct Pointer<T> where T : unmanaged
    {
        internal readonly T* Data;
        private readonly delegate*<T, T> copy;
        private readonly delegate*<ref T, void> end;

        internal Pointer(T* data, delegate*<T, T> copy, delegate*<ref T, void> end)
        {
            Data = data;
            this.copy = copy;
            this.end = end;
        }

        public Pointer<T> offset(long delta) => new(Data + delta, copy, end);
        public T read() => copy == null ? *Data : copy(*Data);
        public void write(T value)
        {
            if (copy == null) { *Data = value; return; }
            T replacement = copy(value);
            end(ref *Data);
            *Data = replacement;
        }

        internal void Release(uint count)
        {
            if (end != null) while (count != 0) end(ref Data[--count]);
            NativeMemory.Free(Data);
        }

        internal void CopyFrom(Pointer<T> source, uint count)
        {
            if (count == 0) return;
            if (copy == null) NativeMemory.Copy(source.Data, Data, Size<T>(count));
            else for (uint i = 0; i < count; ++i) offset(i).write(source.Data[i]);
        }
    }

    public static Pointer<T> pointer<T>((nint Address, uint Count) source) where T : unmanaged =>
        pointer<T>(source, null, null);

    public static Pointer<T> pointer<T>((nint Address, uint Count) source,
        delegate*<T, T> copy, delegate*<ref T, void> end) where T : unmanaged =>
        new((T*)source.Address, copy, end);

    private static nuint Size<T>(uint count) where T : unmanaged
    {
        nuint width = (nuint)sizeof(T);
        if (count > nuint.MaxValue / width) Environment.FailFast("Tsonic storage exhausted");
        return count * width;
    }

    public static Pointer<T> heapAllocate<T>(uint count) where T : unmanaged =>
        heapAllocate<T>(count, null, null);

    public static Pointer<T> heapAllocate<T>(uint count,
        delegate*<T, T> copy, delegate*<ref T, void> end) where T : unmanaged
    {
        if (count == 0) return new(null, copy, end);
        try
        {
            nuint size = Size<T>(count);
            void* address = end == null ? NativeMemory.Alloc(size) : NativeMemory.AllocZeroed(size);
            if (address == null) Environment.FailFast("Tsonic storage exhausted");
            return new((T*)address, copy, end);
        }
        catch (OutOfMemoryException error)
        {
            Environment.FailFast("Tsonic storage exhausted", error);
            throw;
        }
    }

    public static void freeBlock<T>(Pointer<T> first, uint count) where T : unmanaged =>
        first.Release(count);

    public static void copyPrefix<T>(Pointer<T> target, Pointer<T> source, uint count) where T : unmanaged =>
        target.CopyFrom(source, count);

    public static (nint, uint) view<T>(Pointer<T> first, uint count) where T : unmanaged =>
        ((nint)first.Data, count);

    public static (nint, uint) edit<T>(Pointer<T> first, uint start, uint count) where T : unmanaged =>
        ((nint)(first.Data + start), count);
}
