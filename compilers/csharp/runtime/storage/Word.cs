#nullable enable
using System.Threading;

namespace Tsonic.Runtime;

// Exact integer field width, including in an array of subword cells.
internal struct Word<T>(T initial)
{
    internal T Value = initial;
}

// A pointer answers itself with its address.
internal interface IWord<T>
{
    T Exchange(ref T place, T value);
    T CompareExchange(ref T place, T expected, T value);
}

internal static class Word
{
    internal static T Read<T>(ref Word<T> word)
    {
        var value = word.Value;
        Volatile.ReadBarrier();
        return value;
    }

    internal static void Write<T>(ref Word<T> word, T value)
    {
        Volatile.WriteBarrier();
        word.Value = value;
    }

    internal static T Exchange<T>(ref Word<T> word, T value) => default(T) is IWord<T>
        ? ((IWord<T>)default(T)!).Exchange(ref word.Value, value)
        : Interlocked.Exchange(ref word.Value, value);

    internal static T CompareExchange<T>(ref Word<T> word, T expected, T value) => default(T) is IWord<T>
        ? ((IWord<T>)default(T)!).CompareExchange(ref word.Value, expected, value)
        : Interlocked.CompareExchange(ref word.Value, value, expected);

    // One instruction for each type of number. MemoryMarshal.Cast sees the same place as the type that T is.
    internal static T FetchAdd<T>(ref Word<T> word, T increment) where T : struct
    {
        var place = new System.Span<T>(ref word.Value);
        if (typeof(T) == typeof(int)) return (T)(object)FetchAdd(ref As<T, int>(place), (int)(object)increment);
        if (typeof(T) == typeof(uint)) return (T)(object)FetchAdd(ref As<T, uint>(place), (uint)(object)increment);
        if (typeof(T) == typeof(long)) return (T)(object)FetchAdd(ref As<T, long>(place), (long)(object)increment);
        if (typeof(T) == typeof(ulong)) return (T)(object)FetchAdd(ref As<T, ulong>(place), (ulong)(object)increment);
        if (typeof(T) == typeof(short)) return (T)(object)FetchAdd(ref As<T, short>(place), (short)(object)increment);
        if (typeof(T) == typeof(ushort)) return (T)(object)FetchAdd(ref As<T, ushort>(place), (ushort)(object)increment);
        if (typeof(T) == typeof(sbyte)) return (T)(object)FetchAdd(ref As<T, sbyte>(place), (sbyte)(object)increment);
        if (typeof(T) == typeof(byte)) return (T)(object)FetchAdd(ref As<T, byte>(place), (byte)(object)increment);
        throw new System.InvalidOperationException("An addition without an integer");
    }

    private static ref U As<T, U>(System.Span<T> place) where T : struct where U : struct =>
        ref System.Runtime.InteropServices.MemoryMarshal.Cast<T, U>(place)[0];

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
