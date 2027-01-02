#nullable enable
using System.Threading;

namespace Tsonic.Runtime;

// Exact integer field width, including in an array of subword cells.
internal struct Word<T>(T initial)
{
    internal T Value = initial;
}

// The operations of a word in a body that serves several types.
internal interface AtomicWord<T> : Items<Word<T>>
{
    T Read(ref Word<T> word);
    T CompareRead(ref Word<T> word);
    void Write(ref Word<T> word, T value);
    T Exchange(ref Word<T> word, T value);
    T CompareExchange(ref Word<T> word, T expected, T value);
    T FetchAdd(ref Word<T> word, T increment);
}

internal interface AddWord<T>
{
    T FetchAdd(ref T value, T increment);
}

internal readonly struct AddSbyte : AddWord<sbyte> { public sbyte FetchAdd(ref sbyte value, sbyte increment) => Word.FetchAdd(ref value, increment); }
internal readonly struct AddByte : AddWord<byte> { public byte FetchAdd(ref byte value, byte increment) => Word.FetchAdd(ref value, increment); }
internal readonly struct AddShort : AddWord<short> { public short FetchAdd(ref short value, short increment) => Word.FetchAdd(ref value, increment); }
internal readonly struct AddUshort : AddWord<ushort> { public ushort FetchAdd(ref ushort value, ushort increment) => Word.FetchAdd(ref value, increment); }
internal readonly struct AddInt : AddWord<int> { public int FetchAdd(ref int value, int increment) => Word.FetchAdd(ref value, increment); }
internal readonly struct AddUint : AddWord<uint> { public uint FetchAdd(ref uint value, uint increment) => Word.FetchAdd(ref value, increment); }
internal readonly struct AddLong : AddWord<long> { public long FetchAdd(ref long value, long increment) => Word.FetchAdd(ref value, increment); }
internal readonly struct AddUlong : AddWord<ulong> { public ulong FetchAdd(ref ulong value, ulong increment) => Word.FetchAdd(ref value, increment); }

// The checker admits an addition for integers only.
internal readonly struct NoAdd<T> : AddWord<T>
{
    public T FetchAdd(ref T value, T increment) => throw new System.InvalidOperationException("An addition without an integer");
}

// A number, a flag or a character, which Interlocked takes directly.
internal readonly struct PlainWord<T, TAdd> : AtomicWord<T> where TAdd : struct, AddWord<T>
{
    public bool Releases => false;
    public bool Called => false;
    public void Enter(object caller) {}
    public Word<T> Copy(Word<T> value) => throw new System.InvalidOperationException("A copy of an atomic word");
    public void Release(ref Word<T> value) {}
    public T Read(ref Word<T> word)
    {
        var value = word.Value;
        Volatile.ReadBarrier();
        return value;
    }
    public T CompareRead(ref Word<T> word) => Interlocked.CompareExchange(ref word.Value, default!, default!);
    public void Write(ref Word<T> word, T value)
    {
        Volatile.WriteBarrier();
        word.Value = value;
    }
    public T Exchange(ref Word<T> word, T value) => Interlocked.Exchange(ref word.Value, value);
    public T CompareExchange(ref Word<T> word, T expected, T value) => Interlocked.CompareExchange(ref word.Value, value, expected);
    public T FetchAdd(ref Word<T> word, T increment) => default(TAdd).FetchAdd(ref word.Value, increment);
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
