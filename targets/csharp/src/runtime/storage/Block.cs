#nullable enable
using System;

namespace Tsonic.Runtime;

// Part 11 §1. The collector owns the array. In an instrumented program
// a slot's state is independent of every possible bit pattern of T.
internal sealed class Block<T>
{
    private T[] data;
    private readonly bool[]? live;
    private bool retired;

    internal Block(uint size, bool instrument)
    {
        int length = Capacity.Length(size);
        data = new T[length];
        if (instrument) live = new bool[length];
    }

    internal uint Count()
    {
        if (retired) throw new InvalidOperationException("Retired block");
        return (uint)data.Length;
    }

    private void Check(uint first, uint count, bool occupied)
    {
        uint length = Count();
        if (first > length || count > length - first)
            throw new InvalidOperationException("Invalid block interval");
        if (live != null && live.AsSpan((int)first, (int)count).Contains(!occupied))
            throw new InvalidOperationException(occupied ? "Uninitialized block slot" : "Occupied block slot");
    }

    internal void Put(uint index, T item)
    {
        if (live != null)
        {
            Check(index, 1, false);
            live[index] = true;
        }
        data[index] = item;
    }

    internal ref T Element(uint index)
    {
        if (live != null) Check(index, 1, true);
        return ref data[index];
    }

    internal T Take(uint index)
    {
        ref T place = ref Element(index);
        var old = place;
        place = default!;
        if (live != null) live[index] = false;
        return old;
    }

    internal delegate void Release(ref T item);

    internal void End(uint index, Release release)
    {
        T item = Take(index);
        release(ref item);
    }

    internal void Transfer(uint to, Block<T> source, uint from, uint length)
    {
        if (ReferenceEquals(source, this)) throw new InvalidOperationException("Transfer needs two blocks");
        source.Check(from, length, true);
        Check(to, length, false);
        Copy(to, source, from, length, from, length);
    }

    internal void Slide(uint to, uint from, uint length)
    {
        Check(from, length, true);
        if (to > Count() || length > Count() - to) throw new InvalidOperationException("Invalid slide");
        if (from == to || length == 0) return;
        uint distance = to > from ? to - from : from - to;
        uint changed = Math.Min(length, distance);
        Check(to > from ? to + (length - changed) : to, changed, false);
        Copy(to, this, from, length, to > from ? from : from + (length - changed), changed);
    }

    private void Copy(uint to, Block<T> source, uint from, uint length, uint hole, uint cleared)
    {
        var read = source.data.AsSpan((int)from, (int)length);
        var write = data.AsSpan((int)to, (int)length);
        var erase = source.data.AsSpan((int)hole, (int)cleared);
        var commit = live is null ? default : live.AsSpan((int)to, (int)length);
        var vacate = source.live is null ? default : source.live.AsSpan((int)hole, (int)cleared);
        read.CopyTo(write);
        erase.Clear();
        commit.Fill(true);
        vacate.Clear();
    }

    internal void Free()
    {
        Check(0, Count(), false);
        data = Array.Empty<T>();
        retired = true;
    }
}
