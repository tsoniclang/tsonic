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
}
