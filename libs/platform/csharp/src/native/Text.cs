#nullable enable
using System;
using System.Buffers;
using System.Text;
using System.Text.Unicode;

namespace Tsonic.Platform;

public static class Text
{
    public static uint unitLength(ReadOnlySpan<char> text) => (uint)text.Length;

    public static uint utf8Length(ReadOnlySpan<char> text) => (uint)Encoding.UTF8.GetByteCount(text);

    public static uint? scalarAt(ReadOnlySpan<char> text, uint offset) =>
        offset < text.Length && Rune.DecodeFromUtf16(text[(int)offset..], out Rune scalar, out _) == OperationStatus.Done
            ? (uint)scalar.Value : null;

    public static int compareScalars(ReadOnlySpan<char> a, ReadOnlySpan<char> b)
    {
        if (a == b) return 0;
        int at = a.CommonPrefixLength(b);
        if (at == a.Length || at == b.Length) return a.Length.CompareTo(b.Length);
        if (char.IsHighSurrogate(a[at]) != char.IsHighSurrogate(b[at]))
            return char.IsHighSurrogate(a[at]) ? 1 : -1;
        return a[at] < b[at] ? -1 : 1;
    }

    public static uint? findUnits(ReadOnlySpan<char> text, ReadOnlySpan<char> part, uint from)
    {
        if (from > text.Length || (from < text.Length && char.IsLowSurrogate(text[(int)from]))) return null;
        if (!part.IsEmpty && (char.IsLowSurrogate(part[0]) || char.IsHighSurrogate(part[^1]))) return null;
        int hit = text[(int)from..].IndexOf(part, StringComparison.Ordinal);
        return hit < 0 ? null : from + (uint)hit;
    }

    public static string sliceUnits(ReadOnlySpan<char> text, uint first, uint last)
    {
        if (first > last || last > text.Length ||
            (first < text.Length && char.IsLowSurrogate(text[(int)first])) ||
            (last < text.Length && char.IsLowSurrogate(text[(int)last])))
            throw new ArgumentException("The index is out of range");
        return new string(text[(int)first..(int)last]);
    }

    public static string scalarText(uint code) => Rune.IsValid(code)
        ? new Rune(code).ToString()
        : throw new ArgumentException("The value is not a Unicode scalar");

    public static string joined(ReadOnlySpan<string> parts, string separator) => string.Join(separator, parts);

    public static string? decode(ReadOnlySpan<byte> bytes) =>
        Utf8.IsValid(bytes) ? Encoding.UTF8.GetString(bytes) : null;
}
