namespace Tsonic.Runtime;

// A generated policy uses the verified release plan for a closed element.
// Each member is called through default(Policy), so .NET knows the exact struct also where T is shared by reference types.
internal interface ReleaseItem<T>
{
    void Release(ref T value);
    // An end that needs the executor of its caller gets it before, with Transfer.For. No default answer: a default
    // member of an interface would box the policy.
    bool Called { get; }
    void Enter(object caller) {}
}

internal interface Items<T> : ReleaseItem<T>
{
    bool Releases { get; }
    // No copy instruction can reach a move-only policy. A violation is
    // a compiler defect and cannot be caught as a source-language failure.
    T Copy(T value) => throw new System.InvalidOperationException("Copy of a move-only element");
}

// The cleanup of a generic struct that has a body of its own for each application.
internal interface EndHook<T> where T : struct
{
    void End(ref T value, object? caller = null);
}

// A body with parameters compares two values of T through their policy.
internal interface EqualItems<T>
{
    bool Same(T left, T right);
}

internal readonly struct PlainItems<T> : Items<T>
{
    public bool Releases => false;
    public bool Called => false;
    public T Copy(T value) => value;
    public void Release(ref T value) {}
}

internal interface StoredValue<T> where T : struct
{
    T Duplicate() => throw new System.InvalidOperationException("Copy of a move-only value");
    void Release(object? caller = null);
}

internal struct StoredItems<T> : Items<T> where T : struct, StoredValue<T>
{
    private object? caller;
    public readonly bool Releases => true;
    public readonly bool Called => true;
    public void Enter(object caller) => this.caller = caller;
    public readonly T Copy(T value) => value.Duplicate();
    public readonly void Release(ref T value) => value.Release(caller);
}
