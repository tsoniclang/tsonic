#nullable enable
using System;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// One advisory number per thread. Readers never write the table.
// The number can come from a different map, including a different key type.
internal static class MapRead
{
    [ThreadStatic] internal static uint Last;
}

// One-based links leave zero for a miss, including at the largest uint count.
// Entry storage is in insertion order.
internal struct MapBlock<K, V, Policy, Values>
    where K : unmanaged where V : unmanaged where Policy : struct, KeyPolicy<K>
    where Values : struct, Items<V>
{
    // The table owns both buffers until resize or End. Links are one-based indices into initialized entries.
    private unsafe MapEntry<K, V>* entries;
    private unsafe uint* heads;
    private uint capacity;
    private uint used;
    private uint count;

    internal readonly bool HasStorage { get { unsafe { return entries != null; } } }
    internal readonly uint Count() => count;

    internal MapBlock<K, V, Policy, Values> Take()
    {
        var value = this;
        this = default;
        return value;
    }

    internal void Set(MapBlock<K, V, Policy, Values> next)
    {
        End();
        this = next;
    }

    internal void End()
    {
        if (!HasStorage) return;
        try { if (Policy.Releases || Values.Releases) Clear(); }
        finally
        {
            unsafe
            {
                Allocation.Free(entries);
                Allocation.Free(heads);
            }
            this = default;
        }
    }

    // Called only while destroying the entire table. Links no longer
    // participate in lookups. Each live entry is detached exactly once.
    internal ref V DetachLast()
    {
        while (used != 0)
        {
            unsafe
            {
                ref var entry = ref entries[--used];
                if (!entry.Live) continue;
                entry.Live = false;
                --count;
                // The parent keeps this key until the child has finished.
                return ref entry.Value;
            }
        }
        throw new InvalidOperationException();
    }

    internal void FinishLastKey()
    {
        unsafe { Policy.End(ref entries[used].Key); }
    }

    internal void Clear()
    {
        uint limit = used;
        count = used = 0;
        Fault? failure = null;
        while (limit != 0)
        {
            unsafe
            {
                ref var entry = ref entries[--limit];
                if (!entry.Live) continue;
                heads[Bucket(entry.Hash)] = 0;
                entry.Live = false;
                try { Values.End(ref entry.Value); }
                catch (Fault error) { failure = error; }
                Policy.End(ref entry.Key);
            }
        }
        if (failure != null) throw failure;
    }

    internal readonly bool TryNextLive(ref uint scan, out uint at)
    {
        while (scan < used)
        {
            uint position = scan++;
            unsafe { if (!entries[position].Live) continue; }
            at = scan;
            return true;
        }
        at = 0;
        return false;
    }

    internal readonly ref K KeyAt(uint link) { unsafe { return ref entries[link - 1].Key; } }
    internal readonly ref V ValueAt(uint link) { unsafe { return ref entries[link - 1].Value; } }

    // Scale the full 32-bit hash to the bucket range, including non-power-of-two reserves.
    private readonly uint Bucket(uint hash) => (uint)(((ulong)hash * capacity) >> 32);

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    private readonly uint Search(K key, uint hash)
    {
        if (count == 0) return 0;
        unsafe
        {
            uint link = heads[Bucket(hash)];
            while (link != 0)
            {
                ref var item = ref entries[link - 1];
                if (item.Hash == hash && Policy.Equal(item.Key, key)) return link;
                link = item.Next;
            }
        }
        return 0;
    }

    internal readonly uint Find(K key) => Search(key, Policy.Hash(key));

    internal readonly uint Require(K key, uint site)
    {
        uint link = Find(key);
        if (link == 0) throw Fault.At(site, Messages.Key);
        return link;
    }

    internal readonly V? Get(K key)
    {
        uint link = Find(key);
        MapRead.Last = link;
        return link == 0 ? null : Values.Copy(ValueAt(link));
    }

    private void Insert(MapEntry<K, V> item)
    {
        uint bucket = Bucket(item.Hash);
        unsafe
        {
            item.Next = heads[bucket];
            entries[used++] = item;
            heads[bucket] = used;
        }
    }

    private void Compact()
    {
        unsafe
        {
            for (uint i = 0; i < used; ++i)
                if (entries[i].Live) heads[Bucket(entries[i].Hash)] = 0;
        }
        Reindex();
    }

    // Each survivor moves to its own slot or an earlier one. Insert sets
    // both links before the new entry becomes visible.
    private void Reindex()
    {
        uint end = used;
        used = 0;
        unsafe
        {
            for (uint i = 0; i < end; ++i)
                if (entries[i].Live) Insert(entries[i]);
        }
    }

    internal void Reserve(uint size)
    {
        if (size <= capacity) return;
        unsafe
        {
            entries = Allocation.Grow(entries, size);
            Allocation.Free(heads);
            heads = Allocation.Create<uint>(size);
        }
        capacity = size;
        Reindex();
    }

    private void Grow()
    {
        if (used < capacity) return;
        if (count == uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        if (capacity == uint.MaxValue) Compact();
        else Reserve(capacity == 0 ? 4u : capacity > uint.MaxValue / 2 ? uint.MaxValue : capacity * 2);
    }

    // A miss transfers both inputs. A hit consumes only the duplicate key.
    private uint FindOrInsert(K key, V value)
    {
        uint hash = Policy.Hash(key);
        uint link = Search(key, hash);
        if (link != 0)
        {
            Policy.End(ref key);
            return link;
        }
        Grow();
        Insert(new MapEntry<K, V> { Hash = hash, Live = true, Key = key, Value = value });
        ++count;
        return 0;
    }

    internal V? Replace(K key, V value)
    {
        uint link = FindOrInsert(key, value);
        if (link == 0) return null;
        ref V slot = ref ValueAt(link);
        V old = slot;
        slot = value;
        return old;
    }

    private void Install(uint link, V value)
    {
        ref V slot = ref ValueAt(link);
        if (Values.Releases) ReplaceOwner(ref slot, value);
        else slot = value;
    }

    private static void ReplaceOwner(ref V slot, V value)
    {
        V old = slot;
        slot = default;
        try { Values.End(ref old); }
        finally { slot = value; }
    }

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    internal void Put(K key, V value)
    {
        uint link = MapRead.Last;
        unsafe
        {
            if (link != 0 && link <= used && entries[link - 1].Live && Policy.Equal(KeyAt(link), key))
                Policy.End(ref key);
            else
                link = FindOrInsert(key, value);
        }
        if (link != 0) Install(link, value);
    }

    internal V? Remove(K key)
    {
        if (count == 0) return null;
        uint hash = Policy.Hash(key);
        unsafe
        {
            uint* address = heads + Bucket(hash);
            while (*address != 0)
            {
                var item = entries + (*address - 1);
                ref var entry = ref *item;
                if (entry.Hash == hash && Policy.Equal(entry.Key, key))
                {
                    V old = entry.Value;
                    *address = entry.Next;
                    entry.Live = false;
                    Policy.End(ref entry.Key);
                    --count;
                    if (used - count > count) Compact();
                    return old;
                }
                address = &item->Next;
            }
        }
        return null;
    }

    internal void Discard(K key)
    {
        if (Remove(key) is V old) Values.End(ref old);
    }

    internal readonly void ReadAndEnd(K key)
    {
        if (Get(key) is V copy) Values.End(ref copy);
    }

    internal bool Include(K key) => !Replace(key, default).HasValue;
    internal bool Exclude(K key) => Remove(key).HasValue;
}
