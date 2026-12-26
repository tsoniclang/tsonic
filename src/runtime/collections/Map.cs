#nullable enable
using System;

namespace Tsonic.Generated;

// One-based links leave zero for a miss, including at the largest uint count.
// Entry storage is in insertion order.
internal struct MapBlock<K, V, Policy, Values>
    where K : unmanaged where V : unmanaged where Policy : struct, KeyPolicy<K>
    where Values : struct, Items<V>
{
    // The table owns its bucket and entry buffers until resize or release.
    private unsafe MapEntry<K, V>* entries;
    // The table owns its bucket and entry buffers until resize or release.
    private unsafe uint* heads;
    private uint capacity;
    private uint used;
    private uint count;

    // The table owns its bucket and entry buffers until resize or release.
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
        try { Clear(); }
        finally
        {
            // The table owns its bucket and entry buffers until resize or release.
            unsafe { Allocation.Free(entries); }
            // The table owns its bucket and entry buffers until resize or release.
            unsafe { Allocation.Free(heads); }
            this = default;
        }
    }

    // Called only while destroying the entire table. Links no longer
    // participate in lookups. Each live entry is detached exactly once.
    internal ref V DetachLast()
    {
        while (used != 0)
        {
            // The table owns its bucket and entry buffers until resize or release.
            unsafe
            {
                ref var entry = ref entries[--used];
                if (!entry.Live) continue;
                entry.Live = false;
                --count;
                Policy.End(ref entry.Key);
                return ref entry.Value;
            }
        }
        throw new InvalidOperationException();
    }

    internal void Clear()
    {
        Fault? failure = null;
        while (used != 0)
        {
            // The table owns its bucket and entry buffers until resize or release.
            unsafe
            {
                ref var entry = ref entries[--used];
                if (!entry.Live) continue;
                heads[Bucket(entry.Hash)] = 0;
                entry.Live = false;
                --count;
                try { Values.End(ref entry.Value); }
                catch (Fault error) { failure = error; }
                Policy.End(ref entry.Key);
            }
        }
        if (failure != null) throw failure;
    }

    internal readonly uint First() => Following(0);

    internal readonly uint Following(uint link)
    {
        // The table owns its bucket and entry buffers until resize or release.
        unsafe
        {
            for (uint i = link; i < used; ++i)
                if (entries[i].Live) return i + 1;
        }
        return 0;
    }

    // The table owns its bucket and entry buffers until resize or release.
    internal readonly ref K KeyAt(uint link) { unsafe { return ref entries[link - 1].Key; } }
    // The table owns its bucket and entry buffers until resize or release.
    internal readonly ref V ValueAt(uint link) { unsafe { return ref entries[link - 1].Value; } }

    // Scale the full 32-bit hash to the bucket range, including non-power-of-two reserves.
    private readonly uint Bucket(uint hash) => (uint)(((ulong)hash * capacity) >> 32);

    private readonly uint Search(K key, uint hash)
    {
        if (count == 0) return 0;
        // The table owns its bucket and entry buffers until resize or release.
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

    internal readonly uint Require(K key)
    {
        uint link = Find(key);
        if (link == 0) throw new Fault(Messages.Key);
        return link;
    }

    internal readonly V? Get(K key)
    {
        return Get(key, out _);
    }

    internal readonly V? Get(K key, out uint link)
    {
        link = Find(key);
        return link == 0 ? null : Values.Copy(ValueAt(link));
    }

    private void Insert(MapEntry<K, V> item)
    {
        uint bucket = Bucket(item.Hash);
        // The table owns its bucket and entry buffers until resize or release.
        unsafe { item.Next = heads[bucket]; }
        // The table owns its bucket and entry buffers until resize or release.
        unsafe { entries[used++] = item; }
        // The table owns its bucket and entry buffers until resize or release.
        unsafe { heads[bucket] = used; }
    }

    private void Compact()
    {
        // The table owns its bucket and entry buffers until resize or release.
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
        // The table owns its bucket and entry buffers until resize or release.
        unsafe
        {
            for (uint i = 0; i < end; ++i)
                if (entries[i].Live) Insert(entries[i]);
        }
    }

    internal void Reserve(uint size)
    {
        if (size <= capacity) return;
        // The table owns its bucket and entry buffers until resize or release.
        unsafe { entries = Allocation.Grow(entries, size); }
        // The table owns its bucket and entry buffers until resize or release.
        unsafe { Allocation.Free(heads); }
        // The table owns its bucket and entry buffers until resize or release.
        unsafe { heads = Allocation.Create<uint>(size); }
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

    internal V? Replace(K key, V value)
    {
        uint hash = Policy.Hash(key);
        uint link = Search(key, hash);
        if (link != 0) return Update(link, key, value);
        Grow();
        Insert(new MapEntry<K, V> { Hash = hash, Live = true, Key = key, Value = value });
        ++count;
        return null;
    }

    private V Update(uint link, K key, V value)
    {
        V old = ValueAt(link);
        ValueAt(link) = value;
        Policy.End(ref key);
        return old;
    }

    // A link is only a hint. Compaction, removal, or another table can make
    // it unrelated to the requested key. Validate it before using the slot.
    internal void Put(K key, V value, uint link)
    {
        // The table owns its bucket and entry buffers until resize or release.
        unsafe
        {
            if (link == 0 || link > used || !entries[link - 1].Live || !Policy.Equal(KeyAt(link), key))
            {
                Put(key, value);
                return;
            }
        }
        V old = Update(link, key, value);
        if (Values.Releases) Values.End(ref old);
    }

    internal void Put(K key, V value)
    {
        var previous = Replace(key, value);
        if (Values.Releases && previous is V old) Values.End(ref old);
    }

    internal V? Remove(K key)
    {
        if (count == 0) return null;
        uint hash = Policy.Hash(key);
        // The table owns its bucket and entry buffers until resize or release.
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
