#nullable enable
using System;
using System.Threading;

namespace Tsonic.Generated;

internal partial struct Text
{
    // Published ranges never change. A successful reservation is the
    // only way to append to a buffer shared with an earlier value.
    private sealed class Buffer(int capacity, int used)
    {
        internal readonly char[] Data = new char[capacity];
        private int frontier = used;

        internal bool Reserve(int start, int count) =>
            count <= Data.Length - start &&
            Interlocked.CompareExchange(ref frontier, start + count, start) == start;
    }

    private object? backing;
    private uint first;
    private uint units;

    private readonly ReadOnlySpan<char> Data => backing switch
    {
        string text => text.AsSpan((int)first, (int)units),
        Buffer buffer => buffer.Data.AsSpan((int)first, (int)units),
        _ => default
    };

    private static Text Allocate(ulong length, out Span<char> destination, ulong reserve = 0)
    {
        if (length > (uint)Array.MaxLength) Environment.FailFast("Tsonic storage exhausted");
        int capacity = (int)Math.Min((uint)Array.MaxLength, Math.Max(length, reserve));
        if (capacity == 0) { destination = default; return default; }
        var buffer = new Buffer(capacity, (int)length);
        destination = buffer.Data.AsSpan(0, (int)length);
        return new Text { backing = buffer, units = (uint)length };
    }

    internal static Text Literal(string source) => new() { backing = source, units = (uint)source.Length };
    internal static bool IsEmpty(Text value) => value.units == 0;
    internal static uint Units(Text value) => value.units;
    internal static uint Width(uint code) => code < 0x10000 ? 1u : 2u;

    internal static uint CodeAt(Text value, uint index)
    {
        uint first = value.Data[(int)index];
        if (first < 0xd800 || first >= 0xdc00) return first;
        return 0x10000u + ((first - 0xd800u) << 10) + value.Data[(int)index + 1] - 0xdc00u;
    }

    internal readonly bool TryNextScalar(ref uint offset, out uint scalar)
    {
        if (offset == units) { scalar = default; return false; }
        scalar = CodeAt(this, offset);
        offset += Width(scalar);
        return true;
    }

    internal static uint CharacterCount(Text value)
    {
        uint count = 0;
        for (uint i = 0; i < value.units; i += Width(CodeAt(value, i))) ++count;
        return count;
    }

    private static ReadOnlySpan<char> BorrowedUnits(Text text)
    {
        return text.Data;
    }

    // Three bytes per UTF-16 unit cover the worst case. A pair stays together.
    private static ReadOnlySpan<char> EncodingWindow(Text text, uint offset)
    {
        const uint max = int.MaxValue / 3;
        text.first += offset;
        text.units -= offset;
        if (text.units > max)
        {
            text.units = max;
            if (char.IsHighSurrogate(BorrowedUnits(text)[^1])) --text.units;
        }
        return BorrowedUnits(text);
    }

    internal static uint ByteCount(Text value)
    {
        ulong bytes = 0;
        for (uint i = 0; i < value.units;)
        {
            var part = EncodingWindow(value, i);
            bytes += (uint)System.Text.Encoding.UTF8.GetByteCount(part);
            i += (uint)part.Length;
        }
        if (bytes > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        return (uint)bytes;
    }
}
