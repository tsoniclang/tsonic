using System;
using System.Globalization;
using System.Numerics;

namespace Tsonic.Generated;

// Work at the precision of the input. Midpoints are included only for even significands.
internal static class NumberText
{
    internal static int Write(Span<char> output, ulong bits, int width, int bias)
    {
        int largest = bias * 2 + 1;
        int exponent = (int)((bits >> width) & (uint)largest);
        bool negative = (bits >> width) > (uint)largest;
        ulong fraction = bits & ((1UL << width) - 1);
        if (exponent == largest && fraction != 0)
        {
            "NaN".AsSpan().CopyTo(output);
            return 3;
        }
        int at = 0;
        if (negative) output[at++] = '-';
        if (exponent == largest)
        {
            "Infinity".AsSpan().CopyTo(output[at..]);
            return at + 8;
        }
        if (exponent == 0 && fraction == 0)
        {
            output[at] = '0';
            return at + 1;
        }
        ulong significand = exponent == 0 ? fraction : fraction + (1UL << width);
        int scale = Math.Max(1, exponent) - bias - width;
        var interval = new Interval(significand, scale, fraction == 0 && exponent > 1);
        (ulong digits, int power) = interval.Shortest();
        return at + Render(output[at..], digits, power);
    }

    private readonly struct Interval
    {
        private readonly BigInteger lower;
        private readonly BigInteger value;
        private readonly BigInteger upper;
        private readonly BigInteger divisor;
        private readonly bool inclusive;

        internal Interval(ulong mantissa, int exponent, bool narrow)
        {
            BigInteger factor = BigInteger.One << Math.Max(0, exponent - 2);
            divisor = BigInteger.One << Math.Max(0, 2 - exponent);
            value = mantissa * 4 * factor;
            lower = value - (narrow ? factor : factor * 2);
            upper = value + factor * 2;
            inclusive = (mantissa & 1) == 0;
        }

        // Scale the denominator to one significant digit. At each width there
        // are only two neighboring candidates, even at an asymmetric power of two.
        internal (ulong, int) Shortest()
        {
            int power = (int)Math.Floor((value.GetBitLength() - divisor.GetBitLength()) * 0.3010299956639812);
            BigInteger unit = divisor * BigInteger.Pow(10, Math.Max(0, power));
            BigInteger factor = BigInteger.Pow(10, Math.Max(0, -power));
            if (value * factor < unit) { factor *= 10; --power; }
            if (value * factor >= unit * 10) { unit *= 10; ++power; }
            while (true)
            {
                BigInteger below = BigInteger.DivRem(value * factor, unit, out BigInteger rest);
                int low = (below * unit).CompareTo(lower * factor);
                int high = ((below + 1) * unit).CompareTo(upper * factor);
                bool down = low > 0 || (inclusive && low == 0);
                bool up = high < 0 || (inclusive && high == 0);
                if (down || up)
                {
                    int half = (rest * 2).CompareTo(unit);
                    if (!down || (up && (half > 0 || (half == 0 && !below.IsEven)))) ++below;
                    ulong digits = (ulong)below;
                    while (digits % 10 == 0) { digits /= 10; ++power; }
                    return (digits, power);
                }
                factor *= 10;
                --power;
            }
        }
    }

    private static int Render(Span<char> output, ulong digits, int power)
    {
        Span<char> buffer = stackalloc char[20];
        digits.TryFormat(buffer, out int size, provider: CultureInfo.InvariantCulture);
        int point = size + power;
        int at = 0;
        if (point is >= -5 and <= 21)
        {
            if (point <= 0)
            {
                output[at++] = '0';
                output[at++] = '.';
                for (int i = point; i < 0; ++i) output[at++] = '0';
            }
            for (int i = 0; i < size; ++i)
            {
                if (i != 0 && i == point) output[at++] = '.';
                output[at++] = buffer[i];
            }
            while (at < point) output[at++] = '0';
            return at;
        }
        output[at++] = buffer[0];
        if (size > 1) output[at++] = '.';
        for (int i = 1; i < size; ++i) output[at++] = buffer[i];
        output[at++] = 'e';
        output[at++] = point < 1 ? '-' : '+';
        Math.Abs(point - 1).TryFormat(output[at..], out int written, provider: CultureInfo.InvariantCulture);
        return at + written;
    }
}
