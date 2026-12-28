using System;

namespace Tsonic.Generated;

internal partial struct Text
{
    internal static ListBlock<Text, PlainItems<Text>> Split(Text source, Text separator, uint site)
    {
        if (separator.units == 0) throw Fault.At(site, Messages.Separator);
        ListBlock<Text, PlainItems<Text>> result = default;
        uint first = 0;
        for (uint at = 0; at < source.units;)
        {
            if (!Matches(source, at, separator))
            {
                ++at;
                continue;
            }
            result.Add(Portion(source, first, at));
            at += separator.units;
            first = at;
        }
        result.Add(Portion(source, first, source.units));
        return result;
    }

    internal static Text Join(ListBlock<Text, PlainItems<Text>> values, Text separator) => Join(values.Part(), separator);

    internal static Text Join(ReadOnlySpan<Text> values, Text separator)
    {
        uint count = values.Count();
        if (count == 0) return default;
        ulong total = (ulong)(count - 1) * separator.units;
        for (uint i = 0; i < count; ++i)
        {
            if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
            total += values.Element(i).units;
        }
        if (total > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        if (total == 0) return default;
        var result = Allocate(total, out var destination);
        uint at = 0;
        for (uint i = 0; i < count; ++i)
        {
            if (i != 0) WritePart(destination, ref at, separator);
            WritePart(destination, ref at, values.Element(i));
        }
        return result;
    }

    private static void WritePart(Span<char> destination, ref uint at, Text part)
    {
        if (part.units == 0) return;
        part.Data.CopyTo(destination[(int)at..]);
        at += part.units;
    }
}
