#nullable enable
using System;

namespace Tsonic.Generated;

// The policy owns copying and release. Growth moves the existing element claims.
internal struct ListBlock<T, Policy> : StoredValue<ListBlock<T, Policy>> where T : unmanaged where Policy : struct, Items<T>
{
    // The live backing covers the verified element range.
    private unsafe T* data;
    private uint count;
    private uint capacity;

    // The live backing covers the verified element range.
    internal static ListBlock<T, Policy> Create(uint size) { unsafe { return new() { data = Allocation.Create<T>(size), count = size, capacity = size }; } }

    internal static ListBlock<T, Policy> ImportOwners<U>(U[] source, Func<U, T> adopt) where U : IDisposable
    {
        var result = Create((uint)source.Length);
        int next = 0;
        try
        {
            while (next < source.Length)
            {
                int index = next++;
                ArgumentNullException.ThrowIfNull(source[index]);
                // The live backing covers the verified element range.
                unsafe { result.data[index] = adopt(source[index]); }
            }
            return result.Take();
        }
        finally
        {
            try { result.End(); }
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

    internal static ListBlock<T, Policy> Adopt((nint Address, uint Count) input, uint? extent = null)
        => Receive(input, extent, false);

    internal static ListBlock<T, Policy> AdoptZeroed((nint Address, uint Count) input, uint? extent = null)
        => Receive(input, extent, true);

    private static ListBlock<T, Policy> Receive((nint Address, uint Count) input, uint? extent, bool zeroed)
    {
        if (Policy.Releases != zeroed || (extent.HasValue && extent.Value != input.Count) ||
            (input.Count != 0 && input.Address == 0))
        {
            // The live backing covers the verified element range.
            unsafe { Allocation.Free((void*)input.Address); }
            throw new InvalidOperationException("Invalid native buffer");
        }
        // The live backing covers the verified element range.
        unsafe { return new() { data = (T*)input.Address, count = input.Count, capacity = input.Count }; }
    }

    internal static ListBlock<T, Policy> Filled(uint size, T seed)
    {
        var result = Create(size);
        try
        {
            // The live backing covers the verified element range.
            unsafe { for (uint i = 0; i < size; ++i) result.data[i] = Policy.Copy(seed); }
            return result;
        }
        finally { Policy.End(ref seed); }
    }

    // Used for independent zero rows. The language grants no implicit list copy.
    internal readonly ListBlock<T, Policy> Copy() => Duplicate(this);
    public static ListBlock<T, Policy> Duplicate(ListBlock<T, Policy> source)
    {
        var result = Create(source.count);
        // The live backing covers the verified element range.
        unsafe { for (uint i = 0; i < source.count; ++i) result.data[i] = Policy.Copy(source.data[i]); }
        return result;
    }

    public static void Release(ref ListBlock<T, Policy> source) => source.End();

    // Sparse changes can replace a complete default row.
    internal ListBlock<T, Policy> Initial(uint index, T value)
    {
        // The live backing covers the verified element range.
        unsafe { if (Policy.Releases) Policy.End(ref data[index]); }
        // The live backing covers the verified element range.
        unsafe { data[index] = value; }
        return this;
    }

    internal ListBlock<T, Policy> Take()
    {
        ListBlock<T, Policy> result = this;
        this = default;
        return result;
    }

    internal void End()
    {
        if (HasStorage) EndStorage();
    }

    private void EndStorage()
    {
        try { if (Policy.Releases) Clear(); }
        finally
        {
            // The live backing covers the verified element range.
            unsafe { Allocation.Free(data); }
            this = default;
        }
    }

    internal void Set(ListBlock<T, Policy> next)
    {
        End();
        this = next;
    }

    // The live backing covers the verified element range.
    internal readonly bool HasStorage { get { unsafe { return data != null; } } }
    internal readonly uint Count() => count;
    // The live backing covers the verified element range.
    internal readonly Slice<T> Part() { unsafe { return new(data, count); } }
    internal readonly Slice<T> Part(uint start) => Part().Part(start);
    internal readonly Slice<T> Part(uint first, uint end) => Part().Part(first, end);
    internal readonly void Exchange(uint first, uint second) => Part().Exchange(first, second);

    // The Core Bound has run, or the index is statically valid.
    // The live backing covers the verified element range.
    internal readonly ref T Element(uint index) { unsafe { return ref data[index]; } }

    internal readonly ref T At(uint index)
    {
        Bounds.Check(index, count);
        // The live backing covers the verified element range.
        unsafe { return ref data[index]; }
    }

    internal T TakeAt(uint index)
    {
        ref T slot = ref At(index);
        T result = slot;
        slot = default;
        return result;
    }

    internal void Reserve(uint size)
    {
        if (size <= capacity) return;
        // The live backing covers the verified element range.
        unsafe { data = Allocation.Grow(data, size); }
        capacity = size;
    }

    private void Grow()
    {
        if (count == uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        // A single small literal grows straight to the same minimum as an empty list.
        // The live backing covers the verified element range.
        unsafe
        {
            if (count == 0 || (count == 1 && sizeof(T) <= 16)) Reserve(4);
            else Reserve(count > uint.MaxValue / 2 ? uint.MaxValue : count * 2);
        }
    }

    internal void Add(T value)
    {
        if (count == capacity) Grow();
        // The live backing covers the verified element range.
        unsafe { data[count++] = value; }
    }

    internal void Insert(uint index, T value)
    {
        if (index > count)
        {
            Policy.End(ref value);
            throw new Fault(Messages.Bounds);
        }
        if (count == capacity) Grow();
        // The live backing covers the verified element range.
        unsafe { for (uint i = count; i > index; --i) data[i] = data[i - 1]; }
        // The live backing covers the verified element range.
        unsafe { data[index] = value; }
        ++count;
    }

    internal T Remove(uint index)
    {
        Bounds.Check(index, count);
        // The live backing covers the verified element range.
        unsafe
        {
            T result = data[index];
            --count;
            for (uint i = index; i < count; ++i) data[i] = data[i + 1];
            return result;
        }
    }

    internal void ResizeOwned(uint size, T value)
    {
        try { Resize(size, value); }
        finally { Policy.End(ref value); }
    }

    internal void Resize(uint size, T value)
    {
        Reserve(size);
        if (count > size) Trim(size);
        // The live backing covers the verified element range.
        unsafe { for (uint i = count; i < size; ++i) data[i] = Policy.Copy(value); }
        count = size;
    }

    // The pending release keeps the allocation live until this slot ends.
    // The live backing covers the verified element range.
    internal ref T DetachLast() { unsafe { return ref data[--count]; } }

    internal void DiscardAt(uint index)
    {
        T old = Remove(index);
        if (Policy.Releases) Policy.End(ref old);
    }

    internal void EndRange(uint first, uint end)
    {
        uint limit = Math.Min(count, end);
        // The live backing covers the verified element range.
        unsafe { if (Policy.Releases) while (limit > first) Policy.End(ref data[--limit]); }
    }

    // Every live position now belongs to a named slot, skipped, tail
    // or one of the ranges already ended. A hole has no default hook.
    internal void FinishUnpack()
    {
        count = 0;
        End();
    }

    internal void DiscardLast()
    {
        // The live backing covers the verified element range.
        unsafe { if (count != 0) Policy.End(ref data[--count]); }
    }

    internal void Range(in ListBlock<T, Policy> source, uint first, uint end)
    {
        uint limit = Math.Min(end, source.count);
        if (first >= limit) return;
        Extend(0, source.Part(first, limit), true);
        // The live backing covers the verified element range.
        unsafe
        {
            if (Policy.Releases)
                for (uint i = first; i < limit; ++i) source.data[i] = default;
        }
    }

    internal void Append(uint remaining, Slice<T> source)
    {
        Extend(remaining, source, false);
    }

    private void Extend(uint remaining, Slice<T> source, bool owned)
    {
        ulong needed = (ulong)count + source.Count() + remaining;
        if (needed > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        Reserve((uint)needed);
        if (owned || !Policy.Releases)
        {
            // The live backing covers the verified element range.
            unsafe { source.CopyTo(data + count); }
            count += source.Count();
            return;
        }
        // The live backing covers the verified element range.
        unsafe { for (uint i = 0; i < source.Count(); ++i) data[count++] = Policy.Copy(source.Element(i)); }
    }

    internal void AppendOwned<S>(uint remaining, Fixed<T, S> source) where S : unmanaged =>
        Extend(remaining, source.Part(), true);

    internal void AppendOwned<S>(uint remaining, OwnedFixed<T, S, Policy> source) where S : unmanaged =>
        Extend(remaining, source.Part(), true);

    internal void Range<S>(in Fixed<T, S> source, uint first, uint end) where S : unmanaged
    {
        var limit = Math.Min(end, source.Count());
        if (first < limit) Extend(0, source.Part(first, limit), true);
    }

    internal void Range<S>(in OwnedFixed<T, S, Policy> source, uint first, uint end) where S : unmanaged
    {
        var limit = Math.Min(end, source.Count());
        if (first >= limit) return;
        var part = source.Part(first, limit);
        Extend(0, part, true);
        part.Span().Clear();
    }

    internal void AppendOwned(uint remaining, ListBlock<T, Policy> source)
    {
        if (capacity == 0 && remaining == 0)
        {
            this = source;
            return;
        }
        Extend(remaining, source.Part(), true);
        source.count = 0;
        source.End();
    }

    private void Trim(uint size)
    {
        if (!Policy.Releases) { count = size; return; }
        Fault? failure = null;
        while (count > size)
        {
            try { unsafe { /* The live backing covers the verified element range. */ Policy.End(ref data[--count]); } }
            catch (Fault error) { failure = error; }
        }
        if (failure != null) throw failure;
    }

    internal void Clear() => Trim(0);
}
