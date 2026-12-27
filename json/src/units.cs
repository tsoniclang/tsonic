namespace tsonic.json;

using System;

public static class units
{
    public static uint unitCount(ReadOnlySpan<char> text) => (uint)text.Length;

    public static uint unit(ReadOnlySpan<char> text, uint offset)
    {
        if (offset == text.Length) return 128;
        char code = text[(int)offset];
        if (code < 128) return code;
        return char.IsHighSurrogate(code) && offset + 1 < text.Length &&
            char.IsLowSurrogate(text[(int)offset + 1]) ? 134u : 129u;
    }

    public static string part(ReadOnlySpan<char> text, uint start, uint end) =>
        text[(int)start..(int)end].ToString();

    public static uint plainEnd(ReadOnlySpan<char> text, uint offset)
    {
        ReadOnlySpan<char> tail = text[(int)offset..];
        for (int i = 0; i < tail.Length; i++)
            if (tail[i] is < ' ' or > '\x7f' or '"' or '\\') return offset + (uint)i;
        return (uint)text.Length;
    }

    public static bool starts(ReadOnlySpan<char> text, uint offset, ReadOnlySpan<char> prefix) =>
        text[(int)offset..].StartsWith(prefix, StringComparison.Ordinal);

    public static bool same(ReadOnlySpan<char> a, uint first, ReadOnlySpan<char> b, uint second, uint length) =>
        a.Slice((int)first, (int)length).SequenceEqual(b.Slice((int)second, (int)length));
}
