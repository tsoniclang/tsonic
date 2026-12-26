namespace Tsonic.Generated;

// Non-throwing element operations. Types with hooks need the verified release plan.
internal interface Items<T> where T : unmanaged
{
    static abstract bool Releases { get; }
    static abstract T Copy(T value);
    static abstract void End(ref T value);
}

internal readonly struct PlainItems<T> : Items<T> where T : unmanaged
{
    public static bool Releases => false;
    public static T Copy(T value) => value;
    public static void End(ref T value) {}
}
