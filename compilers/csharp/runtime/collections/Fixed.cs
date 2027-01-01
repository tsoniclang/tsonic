#nullable enable
using System;

namespace Tsonic.Runtime;

// A projection takes the caller's row. No instance method can return
// a byref into a defensive copy of a struct receiver.
internal interface Extent<T,S> where S : struct, Extent<T,S>
{
    static abstract uint Length { get; }
    static abstract Span<T> Write(ref S source);
    static abstract ReadOnlySpan<T> Read(in S source);
}

internal struct V0<T> : Extent<T,V0<T>>
{
    public static uint Length => 0;
    public static Span<T> Write(ref V0<T> source) => default;
    public static ReadOnlySpan<T> Read(in V0<T> source) => default;
    internal readonly ref T this[int index] => throw new IndexOutOfRangeException();
}

internal struct Fixed<T,S> : StoredValue<Fixed<T,S>>
    where S : struct, Extent<T,S>
{
    internal S Data;
    internal static uint Length => S.Length;

    internal static Fixed<T,S> Create(uint size)
    {
        if (size != Length) throw new InvalidOperationException("Incorrect fixed extent");
        return default;
    }

    internal static Fixed<T,S> Create(scoped ReadOnlySpan<T> items)
    {
        var result = Create((uint)items.Length);
        items.CopyTo(S.Write(ref result.Data));
        return result;
    }

    internal static Fixed<T,S> Filled(uint size, T seed)
    {
        var value = Create(size);
        S.Write(ref value.Data).Fill(seed);
        return value;
    }

    internal Fixed<T,S> Initial(uint index, T value)
    {
        S.Write(ref Data)[(int)index] = value;
        return this;
    }

    internal readonly uint Count() => Length;
    internal void Exchange(uint first, uint second, string? site = null) => S.Write(ref Data).Exchange(first, second, site);

    internal T TakeAt(uint index)
    {
        ref T slot = ref S.Write(ref Data)[(int)index];
        T value = slot;
        slot = default!;
        return value;
    }

    internal static Fixed<T,S> From(S data) => new() { Data = data };
    internal void FinishUnpack() => this = default;
    internal readonly void EndRange(uint first, uint end) { }
    internal readonly Fixed<T,S> Copy() => this;
    public static Fixed<T,S> Duplicate(Fixed<T,S> source) => source;
    public static void Release(ref Fixed<T,S> source, object? caller) => source = default;
    internal void End() => this = default;
    internal Fixed<T,S> Take()
    {
        var result = this;
        this = default;
        return result;
    }

    internal readonly T[] Export() => S.Read(in Data).ToArray();
    internal static Fixed<T,S>? ImportOptional(T[]? source) =>
        source is null ? null : Import(source);

    internal static Fixed<T,S> Import(T[] source)
    {
        ArgumentNullException.ThrowIfNull(source);
        var result = Create((uint)source.Length);
        source.AsSpan().CopyTo(S.Write(ref result.Data));
        return result;
    }
}

// The live prefix excludes both unfinished copies and detached elements.
internal struct OwnedFixed<T,S,Policy> : StoredValue<OwnedFixed<T,S,Policy>>
    where S : struct, Extent<T,S> where Policy : struct, Items<T>
{
    internal S Data;
    internal uint Live;

    internal static OwnedFixed<T,S,Policy> Create(uint size)
    {
        if (size != S.Length) throw new InvalidOperationException("Incorrect fixed extent");
        return new() { Live = size };
    }

    internal static OwnedFixed<T,S,Policy> From(S storage) =>
        new() { Data = storage, Live = S.Length };

    internal static OwnedFixed<T,S,Policy> Filled(uint size, T seed, Policy policy = default)
    {
        var result = Create(size);
        result.Live = 0;
        try
        {
            Span<T> target = S.Write(ref result.Data);
            while (result.Live < size)
            {
                target[(int)result.Live] = Policy.Copy(seed);
                ++result.Live;
            }
            return result.Take();
        }
        finally
        {
            try { result.End(policy); }
            finally { policy.Release(ref seed); }
        }
    }

    internal OwnedFixed<T,S,Policy> Initial(uint index, T value, Policy policy = default)
    {
        ref T slot = ref S.Write(ref Data)[(int)index];
        policy.Release(ref slot);
        slot = value;
        return this;
    }

    internal readonly uint Count() => Live;
    internal void Exchange(uint first, uint second, string? site = null) => S.Write(ref Data).Exchange(first, second, site);

    internal T TakeAt(uint index)
    {
        ref T slot = ref S.Write(ref Data)[(int)index];
        T value = slot;
        slot = default!;
        return value;
    }

    internal void FinishUnpack() => this = default;

    internal void EndRange(uint first, uint end, Policy policy = default)
    {
        uint next = Math.Min(end, Live);
        Span<T> data = S.Write(ref Data);
        Fault? error = null;
        while (next > first)
        {
            try { policy.Release(ref data[(int)--next]); }
            catch (Fault failure) { error = failure; }
        }
        if (error != null) throw error;
    }

    internal void End(Policy policy = default)
    {
        try { EndRange(0, Live, policy); }
        finally { this = default; }
    }

    internal OwnedFixed<T,S,Policy> Take()
    {
        var result = this;
        this = default;
        return result;
    }

    internal readonly OwnedFixed<T,S,Policy> Copy() => Duplicate(this);
    public static void Release(ref OwnedFixed<T,S,Policy> source, object? caller) => source.End(Transfer.For<T, Policy>(caller));
    public static OwnedFixed<T,S,Policy> Duplicate(OwnedFixed<T,S,Policy> source)
    {
        OwnedFixed<T,S,Policy> result = default;
        try
        {
            Span<T> target = S.Write(ref result.Data);
            ReadOnlySpan<T> input = S.Read(in source.Data);
            while (result.Live < source.Live)
            {
                int i = (int)result.Live;
                target[i] = Policy.Copy(input[i]);
                ++result.Live;
            }
            return result.Take();
        }
        finally { result.End(); }
    }
}

internal static class FixedViews
{
    internal static Span<T> Part<T,S>(this ref Fixed<T,S> value)
        where S : struct, Extent<T,S> => S.Write(ref value.Data);

    internal static ReadOnlySpan<T> ReadPart<T,S>(this in Fixed<T,S> value)
        where S : struct, Extent<T,S> => S.Read(in value.Data);

    internal static Span<T> Part<T,S,P>(this ref OwnedFixed<T,S,P> value)
        where S : struct, Extent<T,S> where P : struct, Items<T> =>
        S.Write(ref value.Data)[..(int)value.Live];

    internal static ReadOnlySpan<T> ReadPart<T,S,P>(this in OwnedFixed<T,S,P> value)
        where S : struct, Extent<T,S> where P : struct, Items<T> =>
        S.Read(in value.Data)[..(int)value.Live];

    internal static ref T DetachLast<T,S,P>(this ref OwnedFixed<T,S,P> value)
        where S : struct, Extent<T,S> where P : struct, Items<T> =>
        ref S.Write(ref value.Data)[(int)--value.Live];
}
