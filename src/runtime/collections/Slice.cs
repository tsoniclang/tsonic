namespace Tsonic.Generated;

internal static class Bounds
{
    internal static void Check(uint index, uint count)
    {
        if (index >= count) throw new Fault(Messages.Bounds);
    }
}

// The verifier owns the loan. The memory is stable until the last use of this view.
internal readonly struct Slice<T> where T : unmanaged
{
    // The live backing covers the verified element range.
    private unsafe readonly T* data;
    private readonly uint count;

    // The live backing covers the verified element range.
    internal unsafe Slice(T* data, uint count)
    {
        this.data = data;
        this.count = count;
    }

    // The live backing covers the verified element range.
    internal global::System.Span<T> Span() { unsafe { return new(data, checked((int)count)); } }
    // The live backing covers the verified element range.
    internal global::System.ReadOnlySpan<T> ReadOnlySpan() { unsafe { return new(data, checked((int)count)); } }

    // The live backing covers the verified element range.
    internal nint Start { get { unsafe { return (nint)data; } } }
    // The live backing covers the verified element range.
    internal static Slice<T> Restore(nint start, uint size) { unsafe { return new((T*)start, size); } }
    internal (nint, uint) Range() => (Start, count);
    internal static Slice<T> Restore((nint Address, uint Count) range) => Restore(range.Address, range.Count);
    internal uint Count() => count;

    // The Core Bound has run, or the index is statically valid.
    // The live backing covers the verified element range.
    internal ref T Element(uint index) { unsafe { return ref data[index]; } }

    internal ref T At(uint index)
    {
        Bounds.Check(index, count);
        // The live backing covers the verified element range.
        unsafe { return ref data[index]; }
    }

    // The destination is a disjoint, already reserved range in the receiving list.
    // The live backing covers the verified element range.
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
    internal Slice<T> Part(uint start) => Part(start, count);

    internal Slice<T> Part(uint start, uint end)
    {
        if (start > count || end > count) throw new Fault(Messages.Bounds);
        if (end < start) throw new Fault(Messages.Order);
        // The live backing covers the verified element range.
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
