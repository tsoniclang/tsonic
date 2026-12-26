using System;
using System.Globalization;

namespace Tsonic.Generated;

internal static class NumberText
{
    internal static int Write(Span<char> output, ulong bits, int width)
    {
        if (width == 7) return Brain(output, (ushort)bits);
        int size;
        var culture = CultureInfo.InvariantCulture;
        bool fits = width switch
        {
            52 => BitConverter.UInt64BitsToDouble(bits).TryFormat(output, out size, "R", culture),
            23 => BitConverter.UInt32BitsToSingle((uint)bits).TryFormat(output, out size, "R", culture),
            10 => BitConverter.UInt16BitsToHalf((ushort)bits).TryFormat(output, out size, "R", culture),
            _ => throw new ArgumentOutOfRangeException(nameof(width))
        };
        if (!fits) throw new System.Diagnostics.UnreachableException();
        int mark = output[..size].IndexOf('E');
        if (mark < 0) return size;

        int start = output[0] == '-' ? 1 : 0;
        Span<char> digits = stackalloc char[17];
        int count = 0;
        for (int i = start; i < mark; ++i)
            if (output[i] != '.') digits[count++] = output[i];
        int exponent = int.Parse(output[(mark + 1)..size], culture);
        return start + Render(output[start..], digits[..count], exponent);
    }

    // .NET has no bfloat16 formatter. A widened float would use different
    // rounding boundaries. Work in quarters of a significand unit instead.
    private static int Brain(Span<char> output, ushort bits)
    {
        int exponent = (bits >> 7) & 255;
        int mantissa = bits & 127;
        if (exponent == 255 && mantissa != 0)
        {
            "NaN".AsSpan().CopyTo(output);
            return 3;
        }
        int at = 0;
        if (bits >= 32768) output[at++] = '-';
        if (exponent == 255)
        {
            "Infinity".AsSpan().CopyTo(output[at..]);
            return at + 8;
        }
        if (exponent == 0 && mantissa == 0)
        {
            output[at] = '0';
            return at + 1;
        }
        if (exponent != 0) mantissa += 128;
        int scale = Math.Max(1, exponent) - 136;
        int power = (int)Math.Floor(Math.Log10(Math.ScaleB(mantissa, scale + 2)));
        // Divide by 10^power before shifting. The exponent range is -41..38.
        // The largest products, including the four-digit search, fit in 128 bits.
        UInt128 factor = (UInt128)1 << Math.Max(0, scale - power);
        UInt128 unit = (UInt128)1 << Math.Max(0, power - scale);
        for (int i = power; i < 0; ++i) factor *= 5;
        for (int i = 0; i < power; ++i) unit *= 5;
        bool narrow = mantissa == 128 && exponent > 1;
        return at + Shortest(output[at..], factor, unit, (4u * (uint)mantissa, narrow), power);
    }

    private static int Shortest(Span<char> output, UInt128 factor, UInt128 unit,
                                (uint Value, bool Narrow) interval, int power)
    {
        var (value, narrow) = interval;
        bool inclusive = (value & 4) == 0;
        for (int places = 1; places <= 4; ++places)
        {
            var (below, rest) = UInt128.DivRem(value * factor, unit);
            UInt128 left = factor * (narrow ? 1u : 2u);
            UInt128 right = factor * 2;
            bool down = rest < left || (inclusive && rest == left);
            bool up = unit - rest < right || (inclusive && unit - rest == right);
            if (down || up)
            {
                if (!down || (up && (rest * 2 > unit || (rest * 2 == unit && (below & 1) != 0)))) ++below;
                Span<char> digits = stackalloc char[5];
                ((uint)below).TryFormat(digits, out int size, provider: CultureInfo.InvariantCulture);
                int exponent = power + size - places;
                while (size > 1 && digits[size - 1] == '0') --size;
                return Render(output, digits[..size], exponent);
            }
            factor *= 10;
        }
        throw new System.Diagnostics.UnreachableException();
    }

    private static int Render(Span<char> output, ReadOnlySpan<char> digits, int exponent)
    {
        int point = exponent + 1;
        int at = 0;
        if (point is >= -5 and <= 21)
        {
            if (point <= 0)
            {
                output[at++] = '0';
                output[at++] = '.';
                for (int i = point; i < 0; ++i) output[at++] = '0';
            }
            for (int i = 0; i < digits.Length; ++i)
            {
                if (i != 0 && i == point) output[at++] = '.';
                output[at++] = digits[i];
            }
            while (at < point) output[at++] = '0';
            return at;
        }
        output[at++] = digits[0];
        if (digits.Length > 1) output[at++] = '.';
        for (int i = 1; i < digits.Length; ++i) output[at++] = digits[i];
        output[at++] = 'e';
        output[at++] = exponent < 0 ? '-' : '+';
        Math.Abs(exponent).TryFormat(output[at..], out int written, provider: CultureInfo.InvariantCulture);
        return at + written;
    }
}
