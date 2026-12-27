namespace Tsonic.Generated;

// A generated policy uses the verified release plan for a closed element.
internal interface ReleaseItem<T> where T : unmanaged
{
    static abstract void End(ref T value);
}

internal interface Items<T> : ReleaseItem<T> where T : unmanaged
{
    static abstract bool Releases { get; }
    // No copy instruction can reach a move-only policy. A violation is
    // a compiler defect and cannot be caught as a source-language failure.
    static virtual T Copy(T value) => throw new System.InvalidOperationException("Copy of a move-only element");
}

internal readonly struct PlainItems<T> : Items<T> where T : unmanaged
{
    public static bool Releases => false;
    public static T Copy(T value) => value;
    public static void End(ref T value) {}
}

internal interface StoredValue<T> where T : unmanaged
{
    static abstract T Duplicate(T value);
    static abstract void Release(ref T value);
}

internal readonly struct StoredItems<T> : Items<T> where T : unmanaged, StoredValue<T>
{
    public static bool Releases => true;
    public static T Copy(T value) => T.Duplicate(value);
    public static void End(ref T value) => T.Release(ref value);
}
