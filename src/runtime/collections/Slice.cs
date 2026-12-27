namespace Tsonic.Generated;

internal static class Bounds
{
    internal static void Below(uint index, uint count, uint site)
    {
        if (index >= count) throw Fault.At(site, Messages.Bounds);
    }

    internal static void Through(uint index, uint count, uint site)
    {
        if (index > count) throw Fault.At(site, Messages.Bounds);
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

    internal global::System.Span<T> Span() { unsafe { return new(data, Allocation.Length(count)); } }
    internal global::System.ReadOnlySpan<T> ReadOnlySpan() { unsafe { return new(data, Allocation.Length(count)); } }

    internal nint Start { get { unsafe { return (nint)data; } } }
    internal static Slice<T> Restore(nint start, uint size) { unsafe { return new((T*)start, size); } }
    internal (nint, uint) Range() => (Start, count);
    internal static Slice<T> Restore((nint Address, uint Count) range) => Restore(range.Address, range.Count);
    internal uint Count() => count;

    // The Core Bound has run, or the index is statically valid.
    internal ref T Element(uint index) { unsafe { return ref data[index]; } }

    private ref T At(uint index, uint site)
    {
        Bounds.Below(index, count, site);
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
    // Both limits are established by a checked split or a bounded internal loop.
    internal Slice<T> Window(uint start, uint end)
    {
        unsafe { return new Slice<T>(data + start, end - start); }
    }

    internal Slice<T> Window(uint start) => Window(start, count);

    internal Slice<T> Part(uint start, uint site)
    {
        Bounds.Through(start, count, site);
        return Window(start);
    }

    internal Slice<T> Part(uint start, uint end, uint site)
    {
        if (end < start) throw Fault.At(site, Messages.Order);
        Bounds.Through(end, count, site);
        return Window(start, end);
    }

    internal void Exchange(uint first, uint second, uint site)
    {
        ref T a = ref At(first, site);
        ref T b = ref At(second, site);
        T saved = a;
        a = b;
        b = saved;
    }
}
