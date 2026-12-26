using System;
using System.Text;

namespace Tsonic.Generated;

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    private static int Row(ReadOnlySpan<int> table, int width, int scalar)
    {
        int left = 0, right = table.Length / width;
        while (left != right)
        {
            int middle = (left + right) / 2;
            if (table[middle * width] <= scalar) left = middle + 1;
            else right = middle;
        }
        return (left - 1) * width;
    }

    private static bool In(ReadOnlySpan<int> table, int scalar)
    {
        int row = Row(table, 2, scalar);
        return row >= 0 && scalar - table[row] < table[row + 1];
    }

    private static bool NextCased(Text source, uint index)
    {
        while (index < source.units)
        {
            int code = (int)CodeAt(source, index);
            if (!In(Unicode.IgnoredRows, code)) return In(Unicode.CasedRows, code);
            index += Width((uint)code);
        }
        return false;
    }

    private static int Single(ReadOnlySpan<int> table, int scalar)
    {
        int row = Row(table, 4, scalar);
        if (row < 0) return scalar;
        int offset = scalar - table[row], stride = table[row + 2];
        if (offset % stride != 0 || offset / stride >= table[row + 1]) return scalar;
        return scalar + table[row + 3];
    }

    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe static void AppendCode(char* output, ref ulong size, int code)
    {
        int width = code < 0x10000 ? 1 : 2;
        if (output != null) new Rune(code).EncodeToUtf16(new Span<char>(output + size, width));
        size += (uint)width;
    }

    // The text owner keeps the UTF-16 range live for this operation.
    private unsafe static ulong Letters(Text value, bool upper, char* output)
    {
        var groups = upper ? Unicode.UpperGroups : Unicode.LowerGroups;
        var rows = upper ? Unicode.UpperRows : Unicode.LowerRows;
        bool previousCased = false;
        ulong size = 0;
        for (uint i = 0; i < value.units;)
        {
            int scalar = (int)CodeAt(value, i);
            i += Width((uint)scalar);
            int row = Row(groups, 4, scalar);
            if (row >= 0 && groups[row] == scalar)
            {
                for (int j = 1; j <= 3 && groups[row + j] != 0; ++j) AppendCode(output, ref size, groups[row + j]);
            }
            else if (!upper && scalar == 0x3a3)
            {
                bool final = previousCased && !NextCased(value, i);
                AppendCode(output, ref size, final ? 0x3c2 : 0x3c3);
            }
            else AppendCode(output, ref size, Single(rows, scalar));
            if (!upper && !In(Unicode.IgnoredRows, scalar)) previousCased = In(Unicode.CasedRows, scalar);
        }
        return size;
    }

    private static Text ChangeCase(Text value, bool upper)
    {
        if (value.units == 0) return default;
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            ulong size = Letters(value, upper, null);
            if (size > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
            var result = new Text { block = TextBlock.Create((uint)size, false), units = (uint)size };
            Letters(value, upper, result.Data);
            return result;
        }
    }

    internal static Text Upper(Text source) => ChangeCase(source, true);
    internal static Text Lower(Text source) => ChangeCase(source, false);
}
