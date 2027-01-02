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

// The storage of a list whose length a generic body does not know: struct Grid<T, TRows>.
internal interface IRows<TRows, T> where TRows : struct, IRows<TRows, T>
{
    static abstract TRows Create(scoped ReadOnlySpan<T> items);
    static abstract TRows Zero(uint size);
    static abstract Span<T> Part(ref TRows rows);
    static abstract ReadOnlySpan<T> ReadPart(in TRows rows);
    static abstract T TakeAt(ref TRows rows, uint index);
}

internal struct V0<T> : Extent<T,V0<T>>
{
    public static uint Length => 0;
    public static Span<T> Write(ref V0<T> source) => default;
    public static ReadOnlySpan<T> Read(in V0<T> source) => default;
    internal readonly ref T this[int index] => throw new IndexOutOfRangeException();
}

internal struct Fixed<T,S> : IStored<Fixed<T,S>>, IRows<Fixed<T,S>, T>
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
    static Fixed<T,S> IRows<Fixed<T,S>, T>.Create(scoped ReadOnlySpan<T> items) => Create(items);
    static Fixed<T,S> IRows<Fixed<T,S>, T>.Zero(uint size) => Create(size);
    static Span<T> IRows<Fixed<T,S>, T>.Part(ref Fixed<T,S> rows) => S.Write(ref rows.Data);
    static ReadOnlySpan<T> IRows<Fixed<T,S>, T>.ReadPart(in Fixed<T,S> rows) => S.Read(in rows.Data);
    static T IRows<Fixed<T,S>, T>.TakeAt(ref Fixed<T,S> rows, uint index) => rows.TakeAt(index);
    void IStored<Fixed<T,S>>.Release(ref Fixed<T,S> value, object? caller) => value = default;
    Fixed<T,S> IStored<Fixed<T,S>>.Copy(in Fixed<T,S> value) => value;
    internal void End(object? caller = null) => this = default;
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
internal struct OwnedFixed<T,S> : IStored<OwnedFixed<T,S>>, IRows<OwnedFixed<T,S>, T>
    where S : struct, Extent<T,S>
{
    internal S Data;
    internal uint Live;

    internal static OwnedFixed<T,S> Create(uint size)
    {
        if (size != S.Length) throw new InvalidOperationException("Incorrect fixed extent");
        return new() { Live = size };
    }

    internal static OwnedFixed<T,S> From(S storage) =>
        new() { Data = storage, Live = S.Length };

    internal static OwnedFixed<T,S> Filled(uint size, T seed, object? caller = null)
    {
        var result = Create(size);
        result.Live = 0;
        try
        {
            Span<T> target = S.Write(ref result.Data);
            while (result.Live < size)
            {
                target[(int)result.Live] = Ask.Copy(seed);
                ++result.Live;
            }
            return result.Take();
        }
        finally
        {
            try { result.End(caller); }
            finally { Ask.End(ref seed, caller); }
        }
    }

    internal OwnedFixed<T,S> Initial(uint index, T value, object? caller = null)
    {
        ref T slot = ref S.Write(ref Data)[(int)index];
        Ask.End(ref slot, caller);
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

    internal void EndRange(uint first, uint end, object? caller = null)
    {
        uint next = Math.Min(end, Live);
        Span<T> data = S.Write(ref Data);
        Fault? error = null;
        while (next > first)
        {
            try { Ask.End(ref data[(int)--next], caller); }
            catch (Fault failure) { error = failure; }
        }
        if (error != null) throw error;
    }

    internal void End(object? caller = null)
    {
        try { EndRange(0, Live, caller); }
        finally { this = default; }
    }

    internal OwnedFixed<T,S> Take()
    {
        var result = this;
        this = default;
        return result;
    }

    internal readonly OwnedFixed<T,S> Copy() => Duplicate();
    static OwnedFixed<T,S> IRows<OwnedFixed<T,S>, T>.Create(scoped ReadOnlySpan<T> items)
    {
        var result = Create((uint)items.Length);
        items.CopyTo(S.Write(ref result.Data));
        return result;
    }
    static OwnedFixed<T,S> IRows<OwnedFixed<T,S>, T>.Zero(uint size) => Create(size);
    static Span<T> IRows<OwnedFixed<T,S>, T>.Part(ref OwnedFixed<T,S> rows) => rows.Part();
    static ReadOnlySpan<T> IRows<OwnedFixed<T,S>, T>.ReadPart(in OwnedFixed<T,S> rows) => rows.ReadPart();
    static T IRows<OwnedFixed<T,S>, T>.TakeAt(ref OwnedFixed<T,S> rows, uint index) => rows.TakeAt(index);
    void IStored<OwnedFixed<T,S>>.Release(ref OwnedFixed<T,S> value, object? caller) => value.End(caller);
    OwnedFixed<T,S> IStored<OwnedFixed<T,S>>.Copy(in OwnedFixed<T,S> value) => value.Duplicate();
    internal readonly OwnedFixed<T,S> Duplicate()
    {
        OwnedFixed<T,S> result = default;
        try
        {
            Span<T> target = S.Write(ref result.Data);
            ReadOnlySpan<T> input = S.Read(in Data);
            while (result.Live < Live)
            {
                int i = (int)result.Live;
                target[i] = Ask.Copy(input[i]);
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

    internal static Span<T> Part<T,S>(this ref OwnedFixed<T,S> value)
        where S : struct, Extent<T,S> =>
        S.Write(ref value.Data)[..(int)value.Live];

    internal static ReadOnlySpan<T> ReadPart<T,S>(this in OwnedFixed<T,S> value)
        where S : struct, Extent<T,S> =>
        S.Read(in value.Data)[..(int)value.Live];

    internal static ref T DetachLast<T,S>(this ref OwnedFixed<T,S> value)
        where S : struct, Extent<T,S> =>
        ref S.Write(ref value.Data)[(int)--value.Live];
}

