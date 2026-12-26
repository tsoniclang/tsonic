#nullable enable
using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.Globalization;

namespace Tsonic.Generated;

internal static class PatternSets
{
    private static readonly int[] offsets = Decode(PatternData.Offsets);
    private static readonly int[] ranges = Decode(PatternData.Ranges);
    private static readonly Dictionary<uint, uint> folded = new();
    private static readonly Dictionary<uint, List<uint>> classes = new();
    private static readonly Dictionary<string, int> sets = new(StringComparer.Ordinal);

    static PatternSets()
    {
        var pairs = Decode(PatternData.Folding);
        for (int i = 0; i < pairs.Length; i += 2)
        {
            uint code = (uint)pairs[i], representative = (uint)pairs[i + 1];
            folded.Add(code, representative);
            if (!classes.TryGetValue(representative, out var row))
                classes.Add(representative, row = new());
            row.Add(code);
        }
        foreach (string row in PatternData.Names.Split(';'))
        {
            int end = row.IndexOf(' ');
            sets.Add(row[..end], int.Parse(row.AsSpan(end + 1), CultureInfo.InvariantCulture));
        }
    }

    private static int[] Decode(string input)
    {
        byte[] bytes = Convert.FromBase64String(input);
        var values = new int[bytes.Length / 4];
        for (int i = 0; i < values.Length; i++)
            values[i] = BinaryPrimitives.ReadInt32LittleEndian(bytes.AsSpan(4 * i));
        return values;
    }

    internal static bool Line(uint c) => c is 10 or 13 or 0x2028 or 0x2029;
    internal static bool Space(uint c) => c is >= 9 and <= 13 or 32 or 160 or 0x1680 or
        >= 0x2000 and <= 0x200a or 0x2028 or 0x2029 or 0x202f or 0x205f or 0x3000 or 0xfeff;
    internal static uint Canonical(uint c) => folded.TryGetValue(c, out uint other) ? other : c;
    internal static bool Word(uint c, bool ignoreCase) =>
        (ignoreCase ? Canonical(c) : c) is >= 'A' and <= 'Z' or >= 'a' and <= 'z' or >= '0' and <= '9' or '_';

    internal static bool Any(uint c, Func<uint, bool> includes)
    {
        if (!classes.TryGetValue(Canonical(c), out var row)) return includes(c);
        foreach (uint member in row) if (includes(member)) return true;
        return false;
    }

    internal static Func<uint, bool> Property(string name, bool invert)
    {
        int set = sets[name];
        return code =>
        {
            int first = offsets[set], limit = offsets[set + 1];
            while (first < limit)
            {
                int at = first + ((limit - first) / 4) * 2;
                if (code < ranges[at]) limit = at;
                else if (code > ranges[at + 1]) first = at + 2;
                else return !invert;
            }
            return invert;
        };
    }
}
