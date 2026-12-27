namespace Tsonic.Generated;

internal static class Bounds
{
    internal static void Below(uint index, uint count)
    {
        if (index >= count) throw new Fault(Messages.Bounds);
    }

    internal static void Through(uint index, uint count)
    {
        if (index > count) throw new Fault(Messages.Bounds);
    }
}

// The verifier owns the loan. The memory is stable until the last use of this view.
internal readonly struct Slice<T> where T : unmanaged
{
    private unsafe readonly T* data;
    private readonly uint count;

    internal unsafe Slice(T* data, uint count)
    {
        this.data = data;
        this.count = count;
    }

    internal global::System.Span<T> Span() { unsafe { return new(data, checked((int)count)); } }
    internal global::System.ReadOnlySpan<T> ReadOnlySpan() { unsafe { return new(data, checked((int)count)); } }

    internal nint Start { get { unsafe { return (nint)data; } } }
    internal static Slice<T> Restore(nint start, uint size) { unsafe { return new((T*)start, size); } }
    internal (nint, uint) Range() => (Start, count);
    internal static Slice<T> Restore((nint Address, uint Count) range) => Restore(range.Address, range.Count);
    internal uint Count() => count;

    // The Core Bound has run, or the index is statically valid.
    internal ref T Element(uint index) { unsafe { return ref data[index]; } }

    internal ref T At(uint index)
    {
        Bounds.Below(index, count);
        unsafe { return ref data[index]; }
    }

    // The destination is a disjoint, already reserved range in the receiving list.
    internal unsafe void CopyTo(T* destination)
    {
        uint start = 0;
        while (start < count)
        {
            int width = (int)System.Math.Min(count - start, (uint)int.MaxValue);
            new System.ReadOnlySpan<T>(data + start, width).CopyTo(new System.Span<T>(destination + start, width));
            start += (uint)width;
        }
    }

    internal Slice<T> Part() => this;
    internal Slice<T> Part(uint start)
    {
        Bounds.Through(start, count);
        unsafe { return new Slice<T>(data + start, count - start); }
    }

    internal Slice<T> Part(uint start, uint end)
    {
        if (end < start) throw new Fault(Messages.Order);
        Bounds.Through(end, count);
        unsafe { return new Slice<T>(data + start, end - start); }
    }

    internal void Exchange(uint first, uint second)
    {
        ref T a = ref At(first);
        ref T b = ref At(second);
        T saved = a;
        a = b;
        b = saved;
    }
}
