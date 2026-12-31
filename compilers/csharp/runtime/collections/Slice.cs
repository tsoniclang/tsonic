#nullable enable
using System;

namespace Tsonic.Runtime;

internal static class Bounds
{
    internal static void Below(uint index, uint count, string? site = null)
    {
        if (index >= count) Fail(site);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    private static void Fail(string? site) => throw Fault.At(Messages.Bounds, site);

    internal static void Through(uint index, uint count, string? site = null)
    {
        if (index > count) throw Fault.At(Messages.Bounds, site);
    }
}

// The verifier owns the loan. The memory is stable until the last use of this view.
internal readonly struct Slice<T>
{
    private readonly Memory<T> range;
    internal Slice(T[]? data, uint count) => range = data.AsMemory(0, (int)count);
    private Slice(Memory<T> values) => range = values;

    public static implicit operator Span<T>(Slice<T> slice) => slice.range.Span;
    public static implicit operator ReadOnlySpan<T>(Slice<T> slice) => slice.range.Span;
    internal Span<T> Span() => range.Span;
    internal ReadOnlySpan<T> ReadOnlySpan() => range.Span;
    internal Memory<T> Range() => range;
    internal static Slice<T> Restore(Memory<T> values) => new(values);
    internal uint Count() => (uint)range.Length;
    internal ref T Element(uint index) => ref range.Span[(int)index];

    internal ref T At(uint index, string? site = null)
    {
        Bounds.Below(index, Count(), site);
        return ref Element(index);
    }

    internal Slice<T> Part() => this;
    internal Slice<T> Window(uint start, uint end) => new(range[(int)start..(int)end]);
    internal Slice<T> Window(uint start) => new(range[(int)start..]);

    internal Slice<T> Part(uint start, string? site = null)
    {
        Bounds.Through(start, Count(), site);
        return Window(start);
    }

    internal Slice<T> Part(uint start, uint end, string? site = null)
    {
        if (end < start) throw Fault.At(Messages.Order, site);
        Bounds.Through(end, Count(), site);
        return Window(start, end);
    }

    internal void Exchange(uint first, uint second, string? site = null)
    {
        ref T a = ref At(first, site);
        ref T b = ref At(second, site);
        T saved = a;
        a = b;
        b = saved;
    }
}

// Call-only views can refer to a CLR caller's stack. The checks below
// preserve the source error and site before using the CLR range.
internal static class BorrowedRange
{
    internal static uint Count<T>(this ReadOnlySpan<T> value) => (uint)value.Length;
    internal static uint Count<T>(this Span<T> value) => (uint)value.Length;
    internal static ref readonly T At<T>(this ReadOnlySpan<T> value, uint index, string? site = null)
    {
        Bounds.Below(index, value.Count(), site);
        return ref value.Element(index);
    }
    internal static ref T At<T>(this Span<T> value, uint index, string? site = null)
    {
        Bounds.Below(index, value.Count(), site);
        return ref value.Element(index);
    }
    internal static ref readonly T Element<T>(this ReadOnlySpan<T> value, uint index) => ref value[(int)index];
    internal static ref T Element<T>(this Span<T> value, uint index) => ref value[(int)index];
    internal static ReadOnlySpan<T> ReadOnlySpan<T>(this ReadOnlySpan<T> value) => value;
    internal static ReadOnlySpan<T> ReadOnlySpan<T>(this Span<T> value) => value;
    internal static Span<T> Span<T>(this Span<T> value) => value;
    internal static Span<T> Part<T>(this Span<T> value) => value;
    internal static ReadOnlySpan<T> Part<T>(this ReadOnlySpan<T> value) => value;
    internal static Span<T> Window<T>(this Span<T> value, uint first) => value[(int)first..];
    internal static ReadOnlySpan<T> Window<T>(this ReadOnlySpan<T> value, uint first) => value[(int)first..];
    internal static Span<T> Window<T>(this Span<T> value, uint first, uint end) => value[(int)first..(int)end];
    internal static ReadOnlySpan<T> Window<T>(this ReadOnlySpan<T> value, uint first, uint end) => value[(int)first..(int)end];

    private static Range Checked(uint first, uint end, uint count, string? site = null)
    {
        if (end < first) throw Fault.At(Messages.Order, site);
        Bounds.Through(end, count, site);
        return (int)first..(int)end;
    }

    internal static Span<T> Part<T>(this Span<T> value, uint first, uint end, string? site = null) =>
        value[Checked(first, end, (uint)value.Length, site)];

    internal static ReadOnlySpan<T> Part<T>(this ReadOnlySpan<T> value, uint first, uint end, string? site = null) =>
        value[Checked(first, end, (uint)value.Length, site)];

    internal static Span<T> Part<T>(this Span<T> value, uint first, string? site = null)
    {
        Bounds.Through(first, (uint)value.Length, site);
        return value[(int)first..];
    }

    internal static ReadOnlySpan<T> Part<T>(this ReadOnlySpan<T> value, uint first, string? site = null)
    {
        Bounds.Through(first, (uint)value.Length, site);
        return value[(int)first..];
    }

    internal static void Exchange<T>(this Span<T> value, uint first, uint second, string? site = null)
    {
        Bounds.Below(first, (uint)value.Length, site);
        Bounds.Below(second, (uint)value.Length, site);
        (value[(int)first], value[(int)second]) = (value[(int)second], value[(int)first]);
    }
}
