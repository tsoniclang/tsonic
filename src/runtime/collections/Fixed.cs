#nullable enable
using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal struct V0<T> where T : unmanaged { }

// Storage is the only field. The same bytes cross a generic supplier
// boundary by value. A zero extent has a marker and no addressable lane.
internal struct Fixed<T, Storage> : StoredValue<Fixed<T, Storage>>
    where T : unmanaged where Storage : unmanaged
{
    internal Storage Data;
    // A nonempty carrier consists only of contiguous T lanes.
    internal static uint Length => typeof(Storage) == typeof(V0<T>) ? 0U : (uint)(Unsafe.SizeOf<Storage>() / Unsafe.SizeOf<T>());

    internal static Fixed<T, Storage> Create(uint size)
    {
        if (size != Length) throw new InvalidOperationException("Incorrect fixed extent");
        return default;
    }

    internal static Fixed<T, Storage> Filled(uint size, T seed)
    {
        var value = Create(size);
        value.Part().Span().Fill(seed);
        return value;
    }

    internal Fixed<T, Storage> Initial(uint index, T value)
    {
        At(index) = value;
        return this;
    }

    internal readonly uint Count() => Length;
    // The live backing covers the verified element range.
    internal readonly Slice<T> Part() { unsafe { return new((T*)Unsafe.AsPointer(in Data), Length); } }
    internal readonly Slice<T> Part(uint first) => Part().Part(first);
    internal readonly Slice<T> Part(uint first, uint end) => Part().Part(first, end);
    internal readonly void Exchange(uint first, uint second) => Part().Exchange(first, second);
    // The verifier or At proved the lane lies within the inline carrier.
    // The verifier or At proved the lane lies within the inline carrier.
    internal readonly ref T Element(uint index) => ref Unsafe.Add(ref Unsafe.As<Storage,T>(ref Unsafe.AsRef(in Data)), (nint)index);

    internal readonly ref T At(uint index)
    {
        Bounds.Check(index, Length);
        return ref Element(index);
    }

    internal T TakeAt(uint index)
    {
        ref T slot = ref At(index);
        T value = slot;
        slot = default;
        return value;
    }

    internal static Fixed<T, Storage> From(Storage data) => new() { Data = data };
    internal void FinishUnpack() => this = default;
    internal readonly void EndRange(uint first, uint end) { }
    internal readonly Fixed<T, Storage> Copy() => this;
    public static Fixed<T, Storage> Duplicate(Fixed<T, Storage> source) => source;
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
    where T : unmanaged where S : unmanaged where Policy : struct, Items<T>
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
        Policy.End(ref At(index));
        Element(index) = value;
        return this;
    }

    internal readonly uint Count() => count;
    internal readonly Slice<T> Part() => items.Part(0, count);
    internal readonly Slice<T> Part(uint first) => Part().Part(first);
    internal readonly Slice<T> Part(uint first, uint end) => Part().Part(first, end);
    internal readonly void Exchange(uint first, uint second) => Part().Exchange(first, second);
    // The verifier or At proved the lane lies within the inline carrier.
    // The verifier or At proved the lane lies within the inline carrier.
    internal readonly ref T Element(uint index) => ref items.Element(index);
    internal readonly ref T At(uint index)
    {
        Bounds.Check(index, count);
        return ref items.Element(index);
    }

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
        OwnedFixed<T, S, Policy> result = default;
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
