namespace tsonic.pointers;

using System;
using System.Runtime.InteropServices;

// Addresses borrow their storage. The optional operations apply only to
// physical descriptors. They never invoke source cleanup hooks.
public static class index
{
    public readonly struct Pointer<T> where T : unmanaged
    {
        internal unsafe readonly T* Data;
        private unsafe readonly delegate*<T, T> copy;
        private unsafe readonly delegate*<ref T, void> end;

        internal unsafe Pointer(T* data, delegate*<T, T> copy, delegate*<ref T, void> end)
        {
            Data = data;
            this.copy = copy;
            this.end = end;
        }

        public Pointer<T> offset(long delta) { unsafe { return new(Data + delta, copy, end); } }
        public T read() { unsafe { return copy == null ? *Data : copy(*Data); } }
        public void write(T value)
        {
            unsafe
            {
                if (copy == null) { *Data = value; return; }
                T replacement = copy(value);
                end(ref *Data);
                *Data = replacement;
            }
        }

        internal void Release(uint count)
        {
            unsafe
            {
                if (end != null) while (count != 0) end(ref Data[--count]);
                NativeMemory.Free(Data);
            }
        }

        internal void CopyFrom(Pointer<T> source, uint count)
        {
            if (count == 0) return;
            unsafe
            {
                if (copy == null) NativeMemory.Copy(source.Data, Data, ((nuint)count * (nuint)sizeof(T)));
                else for (uint i = 0; i < count; ++i) offset(i).write(source.Data[i]);
            }
        }
    }

    public static Pointer<T> pointer<T>((nint Address, uint Count) source) where T : unmanaged { unsafe { return pointer<T>(source, null, null); } }

    public unsafe static Pointer<T> pointer<T>((nint Address, uint Count) source,
        delegate*<T, T> copy, delegate*<ref T, void> end) where T : unmanaged =>
        new((T*)source.Address, copy, end);

    public static Pointer<T> heapAllocate<T>(uint count) where T : unmanaged { unsafe { return heapAllocate<T>(count, null, null); } }

    public unsafe static Pointer<T> heapAllocate<T>(uint count,
        delegate*<T, T> copy, delegate*<ref T, void> end) where T : unmanaged
    {
        if (count == 0) return new(null, copy, end);
        try
        {
            nuint width = (nuint)sizeof(T);
            void* address = end == null ? NativeMemory.Alloc(count, width) : NativeMemory.AllocZeroed(count, width);
            return new((T*)address, copy, end);
        }
        catch (OutOfMemoryException)
        {
            throw new InvalidOperationException("Cannot allocate the heap block");
        }
    }

    public static void freeBlock<T>(Pointer<T> first, uint count) where T : unmanaged =>
        first.Release(count);

    public static void copyPrefix<T>(Pointer<T> target, Pointer<T> source, uint count) where T : unmanaged =>
        target.CopyFrom(source, count);

    public static (nint, uint) view<T>(Pointer<T> first, uint count) where T : unmanaged { unsafe { return ((nint)first.Data, count); } }

    public static (nint, uint) edit<T>(Pointer<T> first, uint start, uint count) where T : unmanaged { unsafe { return ((nint)(first.Data + start), count); } }
}
