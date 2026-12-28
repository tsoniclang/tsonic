using System;
using System.Threading;

namespace Tsonic.Generated;

internal readonly struct Atomic<T> where T : struct
{
    private sealed class Cell(long value, bool cross)
    {
        internal long Value = value;
        internal readonly bool Cross = cross;
    }

    private readonly Cell cell;
    private Atomic(T value, bool cross) => cell = new(Pack(value), cross);

    // The shared checker supplies exactly these closed domains. Preserve
    // the top bit of ulong in both directions even in a checked assembly.
    private static long Pack(T value) => value switch
    {
        bool v => v ? 1L : 0L,
        sbyte v => v, byte v => v, short v => v, ushort v => v,
        int v => v, uint v => v, long v => v, ulong v => unchecked((long)v),
        _ => throw new InvalidOperationException("Invalid atomic type")
    };

    private static T Read(long value)
    {
        if (typeof(T) == typeof(bool)) return (T)(object)(value != 0);
        if (typeof(T) == typeof(sbyte)) return (T)(object)(sbyte)value;
        if (typeof(T) == typeof(byte)) return (T)(object)(byte)value;
        if (typeof(T) == typeof(short)) return (T)(object)(short)value;
        if (typeof(T) == typeof(ushort)) return (T)(object)(ushort)value;
        if (typeof(T) == typeof(int)) return (T)(object)(int)value;
        if (typeof(T) == typeof(uint)) return (T)(object)(uint)value;
        if (typeof(T) == typeof(long)) return (T)(object)value;
        if (typeof(T) == typeof(ulong)) return (T)(object)unchecked((ulong)value);
        throw new InvalidOperationException("Invalid atomic type");
    }

    internal static Atomic<T> Create(T value, bool cross) => new(value, cross);
    internal T Load() => Read(cell.Cross ? Interlocked.CompareExchange(ref cell.Value, 0L, 0L) : cell.Value);
    internal void Store(T value)
    {
        if (cell.Cross) Interlocked.Exchange(ref cell.Value, Pack(value));
        else cell.Value = Pack(value);
    }
}
