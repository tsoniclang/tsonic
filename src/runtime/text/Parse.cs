using System;
using System.Numerics;

namespace Tsonic.Generated;

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    internal static T? ParseInteger<T>(Text source) where T : unmanaged, IBinaryInteger<T>, IMinMaxValue<T>
    {
        uint at = 0;
        bool negative = Sign(source, ref at);
        if (at == source.units) return null;
        ulong value = 0;
        while (at < source.units)
        {
            // The text owner keeps the UTF-16 range live for this operation.
            unsafe
            {
                uint digit = unchecked((uint)(source.Data[at++] - '0'));
                if (digit > 9 || value > (ulong.MaxValue - digit) / 10) return null;
                value = value * 10 + digit;
            }
        }
        Int128 signed = negative ? -(Int128)value : value;
        if (signed < Int128.CreateChecked(T.MinValue) || signed > Int128.CreateChecked(T.MaxValue)) return null;
        return T.CreateChecked(signed);
    }

    private static bool Sign(Text text, ref uint offset)
    {
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { if (offset >= text.units || text.Data[offset] is not ('-' or '+')) return false; }
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { return text.Data[offset++] == '-'; }
    }

    // Keep enough significant digits to distinguish all binary64 rounding boundaries.
    // A nonzero discarded tail distinguishes a tie from the value just above it.
    private struct DecimalInput
    {
        internal BigInteger Magnitude;
        internal long Scale;
        internal bool Sticky;
        private int kept;

        private bool Digits(Text text, ref uint offset, bool fraction)
        {
            uint start = offset;
            // The text owner keeps the UTF-16 range live for this operation.
            unsafe
            {
                while (offset < text.units && char.IsAsciiDigit(text.Data[offset]))
                {
                    int digit = text.Data[offset++] - '0';
                    if (fraction) --Scale;
                    if (kept == 0 && digit == 0) continue;
                    if (kept == 800)
                    {
                        ++Scale;
                        Sticky |= digit != 0;
                    }
                    else
                    {
                        Magnitude = Magnitude * 10 + digit;
                        ++kept;
                    }
                }
            }
            return offset != start;
        }

        internal bool Read(Text text, uint offset)
        {
            if (!Digits(text, ref offset, false)) return false;
            // The text owner keeps the UTF-16 range live for this operation.
            unsafe
            {
                if (offset < text.units && text.Data[offset] == '.')
                {
                    ++offset;
                    if (!Digits(text, ref offset, true)) return false;
                }
            }
            if (offset == text.units) return true;
            // The text owner keeps the UTF-16 range live for this operation.
            unsafe { if (text.Data[offset++] is not ('e' or 'E')) return false; }
            bool negative = Sign(text, ref offset);
            if (offset == text.units) return false;
            long exponent = 0;
            while (offset < text.units)
            {
                // The text owner keeps the UTF-16 range live for this operation.
                unsafe
                {
                    uint digit = unchecked((uint)(text.Data[offset++] - '0'));
                    if (digit > 9) return false;
                    exponent = Math.Min((long)uint.MaxValue + 2048, exponent * 10 + digit);
                }
            }
            Scale += negative ? -exponent : exponent;
            return true;
        }
    }

    private static ulong? ParseBits(Text source, int width, int bias)
    {
        uint at = 0;
        bool negative = Sign(source, ref at);
        var input = new DecimalInput();
        if (!input.Read(source, at)) return null;
        ulong sign = negative ? (ulong)(2 * bias + 2) << width : 0;
        if (input.Magnitude.IsZero || input.Scale < -1200) return sign;
        if (input.Scale > 308) return null;
        BigInteger top = input.Magnitude * BigInteger.Pow(10, Math.Max(0, (int)input.Scale));
        BigInteger bottom = BigInteger.Pow(10, Math.Max(0, -(int)input.Scale));
        int exponent = (int)(top.GetBitLength() - bottom.GetBitLength());
        if (exponent >= 0 ? top < (bottom << exponent) : (top << -exponent) < bottom) --exponent;
        if (exponent > bias) return null;
        int field = Math.Max(1, exponent + bias);
        int shift = width + bias - field;
        if (shift > 0) top <<= shift;
        else bottom <<= -shift;
        BigInteger whole = BigInteger.DivRem(top, bottom, out BigInteger remainder);
        int distance = (remainder * 2).CompareTo(bottom);
        if (distance > 0 || (distance == 0 && (input.Sticky || !whole.IsEven))) ++whole;
        ulong bits = ((ulong)(field - 1) << width) + (ulong)whole;
        return bits >= ((ulong)(2 * bias + 1) << width) ? null : sign | bits;
    }

    internal static double? ParseDouble(Text source) => ParseBits(source, 52, 1023) is ulong bits
        ? BitConverter.UInt64BitsToDouble(bits) : null;
    internal static float? ParseSingle(Text source) => ParseBits(source, 23, 127) is ulong bits
        ? BitConverter.UInt32BitsToSingle((uint)bits) : null;
    internal static Half? ParseHalf(Text source) => ParseBits(source, 10, 15) is ulong bits
        ? BitConverter.UInt16BitsToHalf((ushort)bits) : null;
    internal static BFloat? ParseBFloat(Text source) => ParseBits(source, 7, 127) is ulong bits
        ? new BFloat((ushort)bits) : null;
}
