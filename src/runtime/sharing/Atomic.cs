using System.Threading;

namespace Tsonic.Generated;

// The shared checker restricts T to a boolean or an integer no wider than 64 bits.
internal struct Atomic<T> : StoredValue<Atomic<T>> where T : unmanaged
{
    public static Atomic<T> Duplicate(Atomic<T> value) => value.Copy();
    public static void Release(ref Atomic<T> value) => value.End();

    private Shared<long, PlainItems<long>> handle;

    private static long Pack(T input)
    {
        long bits = 0;
        // The retained control block has a stable native address.
        unsafe { *(T*)&bits = input; }
        return bits;
    }

    internal static Atomic<T> Create(T value, bool cross) =>
        new() { handle = Shared<long, PlainItems<long>>.Create(Pack(value), cross) };

    internal readonly T Load()
    {
        long bits = handle.Cross ? Interlocked.CompareExchange(ref handle.Data, 0L, 0L) : handle.Data;
        // The retained control block has a stable native address.
        unsafe { return *(T*)&bits; }
    }

    internal readonly void Store(T value)
    {
        if (handle.Cross) Interlocked.Exchange(ref handle.Data, Pack(value));
        else handle.Data = Pack(value);
    }

    internal readonly Atomic<T> Copy() => new() { handle = handle.Copy() };
    internal Atomic<T> Take() => new() { handle = handle.Take() };
    internal void Set(Atomic<T> next) => handle.Set(next.handle);
    internal void End() => handle.End();
}
