using System;

namespace Tsonic.Generated;

internal unsafe partial struct Text
{
    internal static int Compare(Text left, Text right)
    {
        uint a = 0, b = 0;
        while (a < left.units && b < right.units)
        {
            uint x = CodeAt(left, a);
            uint y = CodeAt(right, b);
            if (x != y) return x < y ? -1 : 1;
            a += Width(x);
            b += Width(y);
        }
        return a != left.units ? 1 : b != right.units ? -1 : 0;
    }

    private static bool Matches(Text text, uint at, Text part)
    {
        if (part.units > text.units - at) return false;
        for (uint i = 0; i < part.units; ++i)
            if (text.Data[at + i] != part.Data[i]) return false;
        return true;
    }

    internal static bool StartsWith(Text value, Text part) => Matches(value, 0, part);
    internal static bool EndsWith(Text value, Text part) =>
        part.units <= value.units && Matches(value, value.units - part.units, part);

    internal static bool Contains(Text value, Text part)
    {
        if (part.units == 0) return true;
        if (part.units > value.units) return false;
        for (uint i = 0; i <= value.units - part.units; ++i)
            if (Matches(value, i, part)) return true;
        return false;
    }

    private static Text Portion(Text source, uint start, uint end)
    {
        if (end < start) throw new Fault(Messages.Order);
        if (end == start) return default;
        Text result = source.Copy();
        result.first += start;
        result.units = end - start;
        return result;
    }

    private static bool White(char c) => c is >= (char)9 and <= (char)13 or (char)32 or (char)0x85
        or (char)0xa0 or (char)0x1680 or >= (char)0x2000 and <= (char)0x200a or (char)0x2028
        or (char)0x2029 or (char)0x202f or (char)0x205f or (char)0x3000;

    internal static Text Trim(Text source)
    {
        uint start = 0, end = source.units;
        while (start < end && White(source.Data[start])) ++start;
        while (end > start && White(source.Data[end - 1])) --end;
        return Portion(source, start, end);
    }

    internal static Text ReplaceAll(Text source, Text part, Text replacement)
    {
        if (part.units == 0) throw new Fault(Messages.Separator);
        ulong length = 0;
        for (uint i = 0; i < source.units;)
        {
            bool match = Matches(source, i, part);
            length += match ? replacement.units : 1u;
            i += match ? part.units : 1u;
        }
        if (length > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        if (length == 0) return default;
        var result = new Text { block = TextBlock.Create((uint)length, false), units = (uint)length };
        uint at = 0;
        for (uint i = 0; i < source.units;)
        {
            if (!Matches(source, i, part))
            {
                result.Data[at++] = source.Data[i++];
                continue;
            }
            for (uint j = 0; j < replacement.units; ++j) result.Data[at++] = replacement.Data[j];
            i += part.units;
        }
        return result;
    }

    internal static Text? FromCode(uint code)
    {
        if (code > 0x10ffff || code is >= 0xd800 and <= 0xdfff) return null;
        var result = new Text { block = TextBlock.Create(Width(code), false), units = Width(code) };
        new System.Text.Rune((int)code).EncodeToUtf16(new Span<char>(result.Data, (int)result.units));
        return result;
    }
}
