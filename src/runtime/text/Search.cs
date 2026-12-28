using System;

namespace Tsonic.Generated;

internal partial struct Text
{
    internal static bool Equal(Text first, Text second) =>
        first.units == second.units && first.Data.SequenceEqual(second.Data);

    internal static int Compare(Text left, Text right)
    {
        var a = left.Data;
        var b = right.Data;
        int at = a.CommonPrefixLength(b);
        if (at == a.Length || at == b.Length) return a.Length.CompareTo(b.Length);
        if (char.IsHighSurrogate(a[at]) != char.IsHighSurrogate(b[at]))
            return char.IsHighSurrogate(a[at]) ? 1 : -1;
        return a[at] < b[at] ? -1 : 1;
    }

    private static bool Matches(Text text, uint at, Text part) =>
        text.Data[(int)at..].StartsWith(part.Data);

    internal static bool StartsWith(Text value, Text part) => value.Data.StartsWith(part.Data);
    internal static bool EndsWith(Text value, Text part) => value.Data.EndsWith(part.Data);
    internal static bool Contains(Text value, Text part) => value.Data.IndexOf(part.Data) >= 0;

    private static Text Portion(Text source, uint start, uint end)
    {
        if (end == start) return default;
        source.first += start;
        source.units = end - start;
        return source;
    }

    internal static Text Trim(Text source)
    {
        var span = source.Data;
        var left = span.TrimStart();
        int start = span.Length - left.Length;
        return Portion(source, (uint)start, (uint)(start + left.TrimEnd().Length));
    }

    internal static Text ReplaceAll(Text source, Text part, Text replacement, uint site)
    {
        if (part.units == 0) throw Fault.At(site, Messages.Separator);
        ulong length = 0;
        for (uint i = 0; i < source.units;)
        {
            bool match = Matches(source, i, part);
            length += match ? replacement.units : 1u;
            i += match ? part.units : 1u;
        }
        if (length > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        if (length == 0) return default;
        var result = Allocate(length, out var destination);
        uint at = 0;
        for (uint i = 0; i < source.units;)
        {
            if (!Matches(source, i, part))
            {
                destination[(int)at++] = source.Data[(int)i++];
                continue;
            }
            for (uint j = 0; j < replacement.units; ++j) destination[(int)at++] = replacement.Data[(int)j];
            i += part.units;
        }
        return result;
    }

    internal static Text? FromCode(uint code) =>
        System.Text.Rune.TryCreate((int)code, out var rune) ? Literal(rune.ToString()) : null;
}
