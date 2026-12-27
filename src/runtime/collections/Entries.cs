using System;

namespace Tsonic.Generated;

// The key is owned on insertion, borrowed on lookup. Hashing is process-local.
internal interface KeyPolicy<K> where K : unmanaged
{
    static abstract bool Releases { get; }
    static abstract uint Hash(K key);
    static abstract bool Equal(K first, K second);
    static abstract void End(ref K key);
}

internal readonly struct ScalarKey<K> : KeyPolicy<K> where K : unmanaged, IEquatable<K>
{
    public static bool Releases => false;
    public static uint Hash(K key) => unchecked((uint)HashCode.Combine(key));
    public static bool Equal(K first, K second) => first.Equals(second);
    public static void End(ref K key) {}
}

internal struct MapEntry<K, V> where K : unmanaged where V : unmanaged
{
    internal uint Next;
    internal uint Hash;
    internal bool Live;
    internal K Key;
    internal V Value;
}
