#nullable enable
using System;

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
internal readonly struct Slice<T> where T : struct
{
    private readonly Memory<T> range;
    internal Slice(T[]? data, uint count) => range = data.AsMemory(0, (int)count);
    private Slice(Memory<T> values) => range = values;

    internal Span<T> Span() => range.Span;
    internal ReadOnlySpan<T> ReadOnlySpan() => range.Span;
    internal Memory<T> Range() => range;
    internal static Slice<T> Restore(Memory<T> values) => new(values);
    internal uint Count() => (uint)range.Length;
    internal ref T Element(uint index) => ref range.Span[(int)index];

    private ref T At(uint index, uint site)
    {
        Bounds.Below(index, Count(), site);
        return ref Element(index);
    }

    internal Slice<T> Part() => this;
    internal Slice<T> Window(uint start, uint end) => new(range[(int)start..(int)end]);
    internal Slice<T> Window(uint start) => new(range[(int)start..]);

    internal Slice<T> Part(uint start, uint site)
    {
        Bounds.Through(start, Count(), site);
        return Window(start);
    }

    internal Slice<T> Part(uint start, uint end, uint site)
    {
        if (end < start) throw Fault.At(site, Messages.Order);
        Bounds.Through(end, Count(), site);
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
