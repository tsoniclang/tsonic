#nullable enable
using System;

namespace Tsonic.Runtime;

// The caller owns copying and release. Growth moves the existing element claims.
internal struct ListBlock<T> : IStored<ListBlock<T>>, IRows<ListBlock<T>, T>
{
    private T[]? data;
    private uint count;
    private readonly uint CapacityUsed => (uint)(data?.Length ?? 0);

    internal static ListBlock<T> Create(uint size) =>
        new() { data = size == 0 ? Array.Empty<T>() : new T[Capacity.Length(size)], count = size };

    internal static ListBlock<T> ImportOwners<U>(U[] source, Func<U, T> adopt, object? caller = null) where U : IDisposable
    {
        var result = Create((uint)source.Length);
        int next = 0;
        try
        {
            while (next < source.Length)
            {
                int index = next++;
                ArgumentNullException.ThrowIfNull(source[index]);
                result.data![index] = adopt(source[index]);
            }
            return result.Take();
        }
        finally
        {
            try { result.End(caller); }
            finally
            {
                Exception? last = null;
                for (int i = source.Length - 1; i >= next; --i)
                    try { source[i]?.Dispose(); }
                    catch (Exception error) when (error is not OutOfMemoryException) { last = error; }
                if (last != null) throw last;
            }
        }
    }

    internal static ListBlock<T> Adopt(T[] items, uint? extent = null)
    {
        ArgumentNullException.ThrowIfNull(items);
        if (extent.HasValue && extent != items.Length)
            throw new InvalidOperationException("Incorrect provider extent");
        return new() { data = items, count = (uint)items.Length };
    }

    internal static ListBlock<T>? AdoptOptional(T[]? items) => items is null ? null : Adopt(items);

    internal static ListBlock<T> Filled(uint size, T seed, object? caller = null)
    {
        var result = Create(size);
        try
        {
            result.Fill(0, size, seed);
            return result;
        }
        finally { Ask.End(ref seed, caller); }
    }

    // Used for independent zero rows. The language grants no implicit list copy.
    internal readonly ListBlock<T> Copy() => Duplicate();
    internal readonly ListBlock<T> Duplicate()
    {
        var result = Create(count);
        for (uint i = 0; i < count; ++i) result.data![i] = Ask.Copy(data![i]);
        return result;
    }

    static ListBlock<T> IRows<ListBlock<T>, T>.Create(scoped ReadOnlySpan<T> items) => Adopt(items.ToArray());
    static ListBlock<T> IRows<ListBlock<T>, T>.Zero(uint size) => Create(size);
    static Span<T> IRows<ListBlock<T>, T>.Part(ref ListBlock<T> rows) => rows.data.AsSpan(0, (int)rows.count);
    static ReadOnlySpan<T> IRows<ListBlock<T>, T>.ReadPart(in ListBlock<T> rows) => rows.data.AsSpan(0, (int)rows.count);
    static T IRows<ListBlock<T>, T>.TakeAt(ref ListBlock<T> rows, uint index) => rows.TakeAt(index);
    void IStored<ListBlock<T>>.Release(ref ListBlock<T> value, object? caller) => value.End(caller);
    ListBlock<T> IStored<ListBlock<T>>.Copy(in ListBlock<T> value) => value.Duplicate();

    // Sparse changes can replace a complete default row.
    internal ListBlock<T> Initial(uint index, T value, object? caller = null)
    {
        if (Ask.Releases<T>()) { Ask.End(ref data![index], caller); }
        data![index] = value;
        return this;
    }

    internal ListBlock<T> Take()
    {
        ListBlock<T> result = this;
        this = default;
        return result;
    }

    internal void End(object? caller = null)
    {
        try { if (Ask.Releases<T>()) { Clear(caller); } }
        finally { this = default; }
    }

    internal readonly bool HasStorage => data != null;
    internal readonly uint Count() => count;
    internal readonly Slice<T> Part() { return new(data, count); }
    internal readonly Slice<T> Part(uint start, string? site = null) => Part().Part(start, site);
    internal readonly Slice<T> Part(uint first, uint end, string? site = null) => Part().Part(first, end, site);
    internal readonly void Exchange(uint first, uint second, string? site = null) => Part().Exchange(first, second, site);

    internal readonly ref T At(uint index, string? site = null)
    {
        Bounds.Below(index, count, site);
        return ref Element(index);
    }

    // The Core Bound has run, or the index is statically valid.
    internal readonly ref T Element(uint index) { return ref data![index]; }

    internal T TakeAt(uint index)
    {
        ref T slot = ref Element(index);
        T result = slot;
        slot = default!;
        return result;
    }

    internal void Reserve(uint size)
    {
        if (size <= CapacityUsed) return;
        Array.Resize(ref data, Capacity.Length(size));
    }

    private void EnsureCapacity(ulong needed)
    {
        uint capacity = CapacityUsed;
        if (needed > capacity)
            Reserve(capacity == 0 ? (uint)Capacity.Length(needed) : Capacity.Grow(capacity, needed));
    }

    private void Grow() => Reserve(Capacity.Grow(CapacityUsed, count + 1UL));

    internal void Add(T value)
    {
        if (count == CapacityUsed) Grow();
        data![count] = value; ++count;
    }

    internal void Insert(uint index, T value)
    {
        // The Through check precedes handoff of value.
        if (count == CapacityUsed) Grow();
        Array.Copy(data!, index, data!, index + 1, count - index);
        data![index] = value;
        ++count;
    }

    internal T Remove(uint index, string? site = null)
    {
        Bounds.Below(index, count, site);
        return RemoveKnown(index);
    }

    // Called after a bounds check or the positive count test for pop.
    internal T RemoveKnown(uint index)
    {
        T result = data![index];
        --count;
        Array.Copy(data!, index + 1, data!, index, count - index);
        data![count] = default!;
        return result;
    }

    // The closed clone owns its uncommitted result on failure.
    internal delegate T DuplicateItem(in T value);

    internal void ResizeFrom(uint size, in T fill, DuplicateItem? clone, object? caller = null)
    {
        if (size < count) { Trim(size, caller); return; }
        EnsureCapacity(size);
        if (clone == null)
        {
            data.AsSpan((int)count, (int)(size - count)).Fill(fill);
            count = size;
            return;
        }
        while (count < size)
        {
            data![count] = clone(in fill);
            ++count;
        }
    }

    internal void ResizeOwned(uint size, T value, object? caller = null)
    {
        try { Resize(size, value, caller); }
        finally { Ask.End(ref value, caller); }
    }

    internal void Resize(uint size, T value, object? caller = null)
    {
        EnsureCapacity(size);
        if (count > size) { Trim(size, caller); }
        Fill(count, size, value);
        count = size;
    }

    private readonly void Fill(uint first, uint limit, T value)
    {
        if (Ask.Stored<T>())
        {
            for (uint i = first; i < limit; ++i) data![i] = Ask.Copy(value);
            return;
        }
        data.AsSpan((int)first, (int)(limit-first)).Fill(value);
    }

    // The pending release keeps the allocation live until this slot ends.
    internal ref T DetachLast() { return ref data![--count]; }

    internal void DiscardAt(uint index, object? caller = null, string? site = null)
    {
        T old = Remove(index, site);
        if (Ask.Releases<T>()) { Ask.End(ref old, caller); }
    }

    internal void EndRange(uint first, uint end, object? caller = null)
    {
        EndDetached(first, Math.Min(count, end), caller);
    }

    // Every live position now belongs to a named slot, skipped, tail
    // or one of the ranges already ended. A hole has no default hook.
    internal void FinishUnpack()
    {
        count = 0;
        End();
    }

    internal void DiscardLast(object? caller = null)
    {
        if (count != 0) { DiscardAt(count - 1, caller); }
    }

    internal void Range(ref ListBlock<T> source, uint first, uint end)
    {
        uint limit = Math.Min(end, source.count);
        if (first >= limit) return;
        Extend(0, source.Part().Window(first, limit), true);
        if (Ask.Releases<T>())
            for (uint i = first; i < limit; ++i) source.data![i] = default!;
    }

    internal void Append(uint remaining, ReadOnlySpan<T> source)
    {
        Extend(remaining, source, false);
    }

    private void Extend(uint remaining, ReadOnlySpan<T> source, bool owned)
    {
        ulong needed = (ulong)count + source.Count() + remaining;
        EnsureCapacity(needed);
        if (owned || !Ask.Stored<T>())
        {
            source.CopyTo(data.AsSpan((int)count));
            count += source.Count();
            return;
        }
        for (uint i = 0; i < source.Count(); ++i) Add(Ask.Copy(source.Element(i)));
    }

    internal void AppendOwned<S>(uint remaining, Fixed<T, S> source) where S : struct, Extent<T,S> =>
        Extend(remaining, source.Part(), true);

    internal void AppendOwned<S>(uint remaining, OwnedFixed<T,S> source) where S : struct, Extent<T,S> =>
        Extend(remaining, source.Part(), true);

    internal void Range<S>(ref Fixed<T, S> source, uint first, uint end) where S : struct, Extent<T,S>
    {
        var limit = Math.Min(end, source.Count());
        if (first < limit) Extend(0, source.Part().Window(first, limit), true);
    }

    internal void Range<S>(ref OwnedFixed<T,S> source, uint first, uint end) where S : struct, Extent<T,S>
    {
        var limit = Math.Min(end, source.Count());
        if (first >= limit) return;
        var part = source.Part().Window(first, limit);
        Extend(0, part, true);
        part.Clear();
    }

    internal void AppendOwned(uint remaining, ListBlock<T> source)
    {
        if (CapacityUsed == 0 && remaining == 0)
        {
            this = source;
            return;
        }
        Extend(remaining, source.Part(), true);
        source.Part().Span().Clear();
    }

    private void Trim(uint size, object? caller)
    {
        uint limit = count;
        count = size;
        EndDetached(size, limit, caller);
    }

    private void EndDetached(uint first, uint limit, object? caller)
    {
        if (limit <= first) return;
        if (!Ask.Releases<T>())
        {
            data.AsSpan((int)first, (int)(limit-first)).Clear();
            return;
        }
        Fault? failure = null;
        while (limit > first)
        {
            try { Ask.End(ref data![--limit], caller); }
            catch (Fault error) { failure = error; }
            finally { data![limit] = default!; }
        }
        if (failure != null) throw failure;
    }

    internal void Clear(object? caller = null) => Trim(0, caller);
}

// CLR List has value access only. Its storage group excludes loans,
// observable element ends and value copies requiring an item caller.
internal static class ListOps
{
    internal static T Pop<T>(System.Collections.Generic.List<T> list)
    {
        T last = list[^1];
        list.RemoveAt(list.Count - 1);
        return last;
    }

    internal static void DiscardLast<T>(System.Collections.Generic.List<T> list)
    {
        if (list.Count > 0) list.RemoveAt(list.Count - 1);
    }

    internal static T Remove<T>(System.Collections.Generic.List<T> list, uint at, string? site = null)
    {
        Bounds.Below(at, (uint)list.Count, site);
        T value = list[(int)at];
        list.RemoveAt((int)at);
        return value;
    }

    internal static void Exchange<T>(System.Collections.Generic.List<T> list, uint a, uint b, string? site = null)
    {
        Bounds.Below(a, (uint)list.Count, site);
        Bounds.Below(b, (uint)list.Count, site);
        (list[(int)a], list[(int)b]) = (list[(int)b], list[(int)a]);
    }

    internal static void AppendOwned<T>(System.Collections.Generic.List<T> list, uint remaining,
        System.Collections.Generic.List<T> source)
    {
        list.EnsureCapacity(Capacity.Length((ulong)list.Count + (uint)source.Count + remaining));
        list.AddRange(source);
        source.Clear();
    }

    internal static void Resize<T>(System.Collections.Generic.List<T> list, uint size, T value)
    {
        int n = Capacity.Length(size);
        if (n < list.Count) list.RemoveRange(n, list.Count - n);
        list.EnsureCapacity(n);
        while (list.Count < n) list.Add(value);
    }

    internal static void Append<T>(System.Collections.Generic.List<T> list, uint remaining, ReadOnlySpan<T> source)
    {
        list.EnsureCapacity(Capacity.Length((ulong)list.Count + (uint)source.Length + remaining));
        System.Collections.Generic.CollectionExtensions.AddRange(list, source);
    }

    internal static void AppendOwned<T>(System.Collections.Generic.List<T> list, uint remaining, ListBlock<T> source) => Append(list, remaining, source.Part());

    internal static void AppendOwned<T, S>(System.Collections.Generic.List<T> list, uint remaining, Fixed<T, S> source)
        where S : struct, Extent<T,S> => Append(list, remaining, source.Part());
}
