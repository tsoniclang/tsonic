#nullable enable
using System;

namespace Tsonic.Generated;

// Extent witnesses keep static lengths distinct even when T has managed fields.
internal interface Extent<T> where T : struct
{
    static abstract uint Length { get; }
    void Load(ReadOnlySpan<T> source);
    void Store(Span<T> destination);
}

internal struct V0<T> : Extent<T> where T : struct
{
    public static uint Length => 0;
    public void Load(ReadOnlySpan<T> source) {}
    public void Store(Span<T> destination) {}
}

internal struct Fixed<T, Storage> : StoredValue<Fixed<T, Storage>>
    where T : struct where Storage : struct, Extent<T>
{
    private T[]? values;
    internal static uint Length => Storage.Length;

    internal readonly Storage Data
    {
        get
        {
            Storage result = default;
            result.Load(values);
            return result;
        }
    }

    internal static Fixed<T, Storage> Create(uint size)
    {
        if (size != Length) throw new InvalidOperationException("Incorrect fixed extent");
        return new() { values = new T[Capacity.Length(size)] };
    }

    internal static Fixed<T, Storage> Filled(uint size, T seed)
    {
        var value = Create(size);
        value.Part().Span().Fill(seed);
        return value;
    }

    internal Fixed<T, Storage> Initial(uint index, T value)
    {
        Element(index) = value;
        return this;
    }

    internal readonly uint Count() => Length;
    internal readonly Slice<T> Part() => new(values, Length);
    internal readonly Slice<T> Part(uint first, uint site) => Part().Part(first, site);
    internal readonly Slice<T> Part(uint first, uint end, uint site) => Part().Part(first, end, site);
    internal readonly void Exchange(uint first, uint second, uint site) => Part().Exchange(first, second, site);
    internal readonly ref T Element(uint index) => ref values![(int)index];

    internal T TakeAt(uint index)
    {
        ref T slot = ref Element(index);
        T value = slot;
        slot = default;
        return value;
    }

    internal static Fixed<T, Storage> From(Storage data)
    {
        var result = Create(Length);
        data.Store(result.values);
        return result;
    }
    internal void FinishUnpack() => this = default;
    internal readonly void EndRange(uint first, uint end) { }
    internal readonly Fixed<T, Storage> Copy() => Duplicate(this);
    public static Fixed<T, Storage> Duplicate(Fixed<T, Storage> source) =>
        new() { values = source.values == null ? null : (T[])source.values.Clone() };
    public static void Release(ref Fixed<T, Storage> source) => source.End();
    internal void End() => this = default;
    internal void Set(Fixed<T, Storage> next) => this = next;
    internal Fixed<T, Storage> Take()
    {
        var result = this;
        this = default;
        return result;
    }

    internal readonly T[] Export() => Part().ReadOnlySpan().ToArray();
    internal static Fixed<T, Storage>? ImportOptional(T[]? source) =>
        source is null ? null : Import(source);

    internal static Fixed<T, Storage> Import(T[] source)
    {
        ArgumentNullException.ThrowIfNull(source);
        var result = Create((uint)source.Length);
        source.AsSpan().CopyTo(result.Part().Span());
        return result;
    }
}

// Only a live owner may invoke an element policy. No element is live in
// a default slot, after a Take or after a completed unpack.
internal struct OwnedFixed<T, S, Policy> : StoredValue<OwnedFixed<T, S, Policy>>
    where T : struct where S : struct, Extent<T> where Policy : struct, Items<T>
{
    private Fixed<T, S> items;
    private uint count;
    internal readonly S Data => items.Data;

    internal static OwnedFixed<T, S, Policy> Create(uint size) =>
        new() { items = Fixed<T, S>.Create(size), count = size };

    internal static OwnedFixed<T, S, Policy> From(S storage) =>
        new() { items = Fixed<T, S>.From(storage), count = Fixed<T, S>.Length };

    internal static OwnedFixed<T, S, Policy> Filled(uint size, T seed)
    {
        var result = Create(size);
        result.count = 0;
        try
        {
            while (result.count < size)
            {
                result.Element(result.count) = Policy.Copy(seed);
                ++result.count;
            }
            return result.Take();
        }
        finally { result.End(); Policy.End(ref seed); }
    }

    internal OwnedFixed<T, S, Policy> Initial(uint index, T value)
    {
        Policy.End(ref Element(index));
        Element(index) = value;
        return this;
    }

    internal readonly uint Count() => count;
    internal readonly Slice<T> Part() => items.Part().Window(0, count);
    internal readonly Slice<T> Part(uint first, uint site) => Part().Part(first, site);
    internal readonly Slice<T> Part(uint first, uint end, uint site) => Part().Part(first, end, site);
    internal readonly void Exchange(uint first, uint second, uint site) => Part().Exchange(first, second, site);
    internal readonly ref T Element(uint index) => ref items.Element(index);

    internal T TakeAt(uint index) => items.TakeAt(index);
    internal ref T DetachLast() => ref items.Element(--count);
    internal void FinishUnpack() => this = default;

    internal void EndRange(uint first, uint end)
    {
        uint next = Math.Min(end, count);
        Fault? error = null;
        while (next > first)
        {
            try { Policy.End(ref Element(--next)); }
            catch (Fault failure) { error = failure; }
        }
        if (error != null) throw error;
    }

    internal void End()
    {
        try { EndRange(0, count); }
        finally { this = default; }
    }

    internal OwnedFixed<T, S, Policy> Take()
    {
        var result = this;
        this = default;
        return result;
    }

    internal void Set(OwnedFixed<T, S, Policy> next)
    {
        End();
        this = next;
    }

    internal readonly OwnedFixed<T, S, Policy> Copy() => Duplicate(this);
    public static void Release(ref OwnedFixed<T, S, Policy> source) => source.End();
    public static OwnedFixed<T, S, Policy> Duplicate(OwnedFixed<T, S, Policy> source)
    {
        var result = Create(source.count);
        result.count = 0;
        try
        {
            while (result.count < source.count)
            {
                result.Element(result.count) = Policy.Copy(source.Element(result.count));
                ++result.count;
            }
            return result.Take();
        }
        finally { result.End(); }
    }
}
