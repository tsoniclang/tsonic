#nullable enable
using System;
using System.Threading;

namespace Tsonic.Runtime;

// Exact integer field width, including in an array of subword cells.
internal sealed class Word<T>(T initial)
{
    internal T Value = initial;
}

// A pointer can include managed provenance. Compare the selected
// addresses under the same lock as the update without boxing either.
internal sealed class LockedWord<T>(T initial)
{
    private readonly Lock gate = new();
    private T value = initial;

    internal T Load() { lock (gate) return value; }
    internal void Store(T next) { lock (gate) value = next; }

    internal T Exchange(T next)
    {
        lock (gate)
        {
            T previous = value;
            value = next;
            return previous;
        }
    }

    internal T CompareExchange(T expected, T desired, Func<T,T,bool> equal)
    {
        lock (gate)
        {
            T previous = value;
            if (equal(previous, expected)) value = desired;
            return previous;
        }
    }
}

internal static class Word
{
    internal static sbyte FetchAdd(ref sbyte value, sbyte increment)
    {
        var seen = Volatile.Read(ref value);
        while (true)
        {
            var next = unchecked((sbyte)(seen + increment));
            var observed = Interlocked.CompareExchange(ref value, next, seen);
            if (observed == seen) return observed;
            seen = observed;
        }
    }

    internal static byte FetchAdd(ref byte value, byte increment)
    {
        var seen = Volatile.Read(ref value);
        while (true)
        {
            var next = unchecked((byte)(seen + increment));
            var observed = Interlocked.CompareExchange(ref value, next, seen);
            if (observed == seen) return observed;
            seen = observed;
        }
    }

    internal static short FetchAdd(ref short value, short increment)
    {
        var seen = Volatile.Read(ref value);
        while (true)
        {
            var next = unchecked((short)(seen + increment));
            var observed = Interlocked.CompareExchange(ref value, next, seen);
            if (observed == seen) return observed;
            seen = observed;
        }
    }

    internal static ushort FetchAdd(ref ushort value, ushort increment)
    {
        var seen = Volatile.Read(ref value);
        while (true)
        {
            var next = unchecked((ushort)(seen + increment));
            var observed = Interlocked.CompareExchange(ref value, next, seen);
            if (observed == seen) return observed;
            seen = observed;
        }
    }

    internal static int FetchAdd(ref int value, int increment)
        => unchecked(Interlocked.Add(ref value, increment) - increment);

    internal static uint FetchAdd(ref uint value, uint increment)
        => unchecked(Interlocked.Add(ref value, increment) - increment);

    internal static long FetchAdd(ref long value, long increment)
        => unchecked(Interlocked.Add(ref value, increment) - increment);

    internal static ulong FetchAdd(ref ulong value, ulong increment)
        => unchecked(Interlocked.Add(ref value, increment) - increment);

}
