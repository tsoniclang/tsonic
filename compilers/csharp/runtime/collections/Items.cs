namespace Tsonic.Runtime;

// A generated policy uses the verified release plan for a closed element.
internal interface ReleaseItem<T>
{
    void Release(ref T value);
    // An end that needs the executor of its caller gets it before, with Transfer.For.
    static virtual bool Called => false;
    void Enter(object caller) {}
}

internal interface Items<T> : ReleaseItem<T>
{
    static abstract bool Releases { get; }
    // No copy instruction can reach a move-only policy. A violation is
    // a compiler defect and cannot be caught as a source-language failure.
    static virtual T Copy(T value) => throw new System.InvalidOperationException("Copy of a move-only element");
}

// The cleanup of a generic struct that has a body of its own for each application.
internal interface EndHook<T> where T : struct
{
    static abstract void End(ref T value, object? caller = null);
}

// A body with parameters compares two values of T through their policy.
internal interface EqualItems<T>
{
    static abstract bool Same(T left, T right);
}

internal readonly struct PlainItems<T> : Items<T>
{
    public static bool Releases => false;
    public static T Copy(T value) => value;
    public void Release(ref T value) {}
}

internal interface StoredValue<T> where T : struct
{
    static virtual T Duplicate(T value) => throw new System.InvalidOperationException("Copy of a move-only value");
    static abstract void Release(ref T value, object? caller = null);
}

internal struct StoredItems<T> : Items<T> where T : struct, StoredValue<T>
{
    private object? caller;
    public static bool Releases => true;
    public static bool Called => true;
    public void Enter(object caller) => this.caller = caller;
    public static T Copy(T value) => T.Duplicate(value);
    public readonly void Release(ref T value) => T.Release(ref value, caller);
}
