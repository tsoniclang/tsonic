using System;
using System.Numerics;

namespace Tsonic.Generated;

internal readonly struct BFloat(ushort bits)
{
    internal readonly ushort Bits = bits;
    public static implicit operator double(BFloat value) => BitConverter.UInt32BitsToSingle((uint)value.Bits << 16);
}

internal static class SmallFloat
{
    // Round a nonnegative integer times 2^(-shift) to nearest, resolving ties by parity.
    private static ulong Round(ulong value, int shift)
    {
        if (shift <= 0) return value << -shift;
        if (shift > 64) return 0;
        ulong half = 1UL << (shift - 1);
        if (shift == 64) return value > half ? 1UL : 0UL;
        ulong whole = value >> shift;
        ulong tail = value & ((half << 1) - 1);
        return tail > half || (tail == half && (whole & 1) != 0) ? whole + 1 : whole;
    }

    // Pack a magnitude times 2^scale. A carry from the low bits increments the exponent,
    // including the transitions from subnormal to normal and from maximum finite to infinity.
    private static ushort Pack(ulong magnitude, int scale, int width, int bias)
    {
        if (magnitude == 0) return 0;
        int top = BitOperations.Log2(magnitude);
        int exponent = top + scale + bias;
        int limit = (bias * 2 + 1) << width;
        if (exponent >= bias * 2 + 1) return (ushort)limit;
        if (exponent <= 0) return (ushort)Round(magnitude, 1 - bias - scale - width);
        return (ushort)(((exponent - 1) << width) + (int)Round(magnitude, top - width));
    }

    private static ushort Bits(double value, int width, int bias)
    {
        ulong raw = BitConverter.DoubleToUInt64Bits(value);
        int sign = (int)(raw >> 48) & 0x8000;
        int exponent = (int)((raw >> 52) & 2047);
        ulong trailing = raw & ((1UL << 52) - 1);
        if (exponent == 2047)
        {
            int payload = trailing == 0 ? 0 : (1 << (width - 1)) | (int)(trailing >> (52 - width));
            return (ushort)(sign | ((bias * 2 + 1) << width) | payload);
        }
        if (exponent == 0) return (ushort)sign;
        return (ushort)(sign | Pack(trailing | (1UL << 52), exponent - 1075, width, bias));
    }

    private static ushort Signed(long value, int width, int bias)
    {
        ulong magnitude = value < 0 ? unchecked(0UL - (ulong)value) : (ulong)value;
        return (ushort)((value < 0 ? 0x8000 : 0) | Pack(magnitude, 0, width, bias));
    }

    internal static Half ToHalf(double value) => BitConverter.UInt16BitsToHalf(Bits(value, 10, 15));
    internal static Half ToHalf(long value) => BitConverter.UInt16BitsToHalf(Signed(value, 10, 15));
    internal static Half ToHalf(ulong value) => BitConverter.UInt16BitsToHalf(Pack(value, 0, 10, 15));
    internal static BFloat ToBFloat(double value) => new(Bits(value, 7, 127));
    internal static BFloat ToBFloat(long value) => new(Signed(value, 7, 127));
    internal static BFloat ToBFloat(ulong value) => new(Pack(value, 0, 7, 127));
}
