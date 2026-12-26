using System;

namespace Tsonic.Generated;

// This specialization has no per-element cleanup. No CLR array or signed length.
internal unsafe struct ListBlock<T> where T : unmanaged
{
    private T* data;
    private uint count;
    private uint capacity;

    internal static ListBlock<T> Create(uint size) =>
        new() { data = Allocation.Create<T>(size), count = size, capacity = size };

    internal ListBlock<T> Take()
    {
        ListBlock<T> result = this;
        this = default;
        return result;
    }

    internal void End()
    {
        Allocation.Free(data);
        this = default;
    }

    internal void Set(ListBlock<T> next)
    {
        End();
        this = next;
    }

    internal readonly uint Count() => count;
    internal readonly Slice<T> Part() => new(data, count);
    internal readonly Slice<T> Part(uint start) => Part().Part(start);
    internal readonly Slice<T> Part(uint first, uint end) => Part().Part(first, end);
    internal readonly void Exchange(uint first, uint second) => Part().Exchange(first, second);

    internal readonly ref T At(uint index)
    {
        Bounds.Check(index, count);
        return ref data[index];
    }

    internal void Reserve(uint size)
    {
        if (size <= capacity) return;
        T* storage = Allocation.Create<T>(size);
        ulong bytes = (ulong)sizeof(T) * count;
        if (bytes != 0) Buffer.MemoryCopy(data, storage, bytes, bytes);
        Allocation.Free(data);
        data = storage;
        capacity = size;
    }

    private void Grow()
    {
        if (count < capacity) return;
        if (count == uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        Reserve(count == 0 ? 4u : count > uint.MaxValue / 2 ? uint.MaxValue : count * 2);
    }

    internal void Add(T value)
    {
        Grow();
        data[count++] = value;
    }

    internal void Insert(uint index, T value)
    {
        if (index > count) throw new Fault(Messages.Bounds);
        Grow();
        for (uint i = count; i > index; --i) data[i] = data[i - 1];
        data[index] = value;
        ++count;
    }

    internal T Remove(uint index)
    {
        Bounds.Check(index, count);
        T result = data[index];
        --count;
        for (uint i = index; i < count; ++i) data[i] = data[i + 1];
        return result;
    }

    internal void Resize(uint size, T value)
    {
        Reserve(size);
        for (uint i = count; i < size; ++i) data[i] = value;
        count = size;
    }

    internal void DiscardLast()
    {
        if (count != 0) --count;
    }

    internal void Range(in ListBlock<T> source, uint first, uint end)
    {
        uint limit = Math.Min(end, source.count);
        if (first < limit) Append(0, source.Part(first, limit));
    }

    internal void Append(uint remaining, Slice<T> source)
    {
        ulong needed = (ulong)count + source.Count() + remaining;
        if (needed > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        Reserve((uint)needed);
        for (uint i = 0; i < source.Count(); ++i) data[count++] = source.At(i);
    }

    internal void AppendOwned(uint remaining, ListBlock<T> source)
    {
        try { Append(remaining, source.Part()); }
        finally { source.End(); }
    }

    internal void Clear() => count = 0;
}
