namespace Tsonic.Generated;

// Non-throwing element operations. Types with hooks need the verified release plan.
internal interface ReleaseItem<T> where T : unmanaged
{
    static abstract void End(ref T value);
}

internal interface Items<T> : ReleaseItem<T> where T : unmanaged
{
    static abstract bool Releases { get; }
    static abstract T Copy(T value);
}

internal readonly struct PlainItems<T> : Items<T> where T : unmanaged
{
    public static bool Releases => false;
    public static T Copy(T value) => value;
    public static void End(ref T value) {}
}

internal interface NestedBlock<T> where T : unmanaged
{
    static abstract T Duplicate(T value);
    static abstract void Release(ref T value);
}

internal readonly struct NestedItems<T> : Items<T> where T : unmanaged, NestedBlock<T>
{
    public static bool Releases => true;
    public static T Copy(T value) => T.Duplicate(value);
    public static void End(ref T value) => T.Release(ref value);
}
