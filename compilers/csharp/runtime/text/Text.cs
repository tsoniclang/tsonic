#nullable enable
using System;
using System.Threading;

namespace Tsonic.Runtime;

internal partial struct Text : IEquatable<Text>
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

    public static bool operator ==(Text first, Text second) =>
        first.units == second.units &&
        (first.units == 0 ||
         (ReferenceEquals(first.backing, second.backing) && first.first == second.first) ||
         first.Data.SequenceEqual(second.Data));

    public static bool operator !=(Text first, Text second) => !(first == second);

    public static bool operator ==(Text value, string? other) =>
        other is not null && value.units == other.Length && value.Data.SequenceEqual(other.AsSpan());

    public static bool operator !=(Text value, string? other) => !(value == other);

    public readonly bool Equals(Text other) => this == other;
    public override readonly bool Equals(object? other) => other is Text text && this == text;
    public override readonly int GetHashCode() => string.GetHashCode(Data);

    private static Text Allocate(ulong length, out Span<char> destination, ulong reserve = 0)
    {
        if (length > (uint)Array.MaxLength) Environment.FailFast("Tsonic storage exhausted");
        int capacity = (int)Math.Min((uint)Array.MaxLength, Math.Max(length, reserve));
        if (capacity == 0) { destination = default; return default; }
        var buffer = new Buffer(capacity, (int)length);
        destination = buffer.Data.AsSpan(0, (int)length);
        return new Text { backing = buffer, first = 0, units = (uint)length };
    }

    internal static Text Literal(string source) => new() { backing = source, first = 0, units = (uint)source.Length };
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

    private static ReadOnlySpan<char> BorrowedUnits(Text text)
    {
        return text.Data;
    }
}
