#nullable enable
using System;
using System.Numerics;

public static class frontend_platform_wide
{
    public sealed class Wide : IDisposable
    {
        internal BigInteger Value;
        internal Wide(BigInteger value) => Value = value;
        public void Dispose() => Value = default;
    }

    public static Wide wideWord(uint word) => new(word);
    public static Wide wideWords(uint high, uint low) => new(((ulong)high << 32) | low);
    public static Wide? truncateWide(double value) => double.IsFinite(value) ? new(new BigInteger(value)) : null;
    public static void appendDigit(Wide target, uint radix, uint digit) =>
        target.Value = target.Value * radix + digit;

    public static Wide addWide(Wide a, Wide b) => new(a.Value + b.Value);
    public static Wide subtractWide(Wide a, Wide b) => new(a.Value - b.Value);
    public static Wide multiplyWide(Wide a, Wide b) => new(a.Value * b.Value);
    public static Wide quotientWide(Wide a, Wide b) => new(a.Value / b.Value);
    public static Wide remainderWide(Wide a, Wide b) => new(a.Value % b.Value);
    public static Wide andWide(Wide a, Wide b) => new(a.Value & b.Value);
    public static Wide orWide(Wide a, Wide b) => new(a.Value | b.Value);
    public static Wide xorWide(Wide a, Wide b) => new(a.Value ^ b.Value);
    public static Wide invertWide(Wide n) => new(~n.Value);
    public static Wide negateWide(Wide n) => new(-n.Value);
    public static int compareWide(Wide a, Wide b) => a.Value.CompareTo(b.Value);
    public static uint lowWord(Wide n) => (uint)(n.Value & uint.MaxValue);
    public static uint highWord(Wide n) => (uint)((n.Value >> 32) & uint.MaxValue);

    public static uint wideLength(Wide n)
    {
        if (n.Value.Sign < 0) throw new ArgumentOutOfRangeException(nameof(n), "Expected a magnitude");
        long bits = n.Value.GetBitLength();
        if (bits > uint.MaxValue) Environment.FailFast("Tsonic storage exhausted");
        return (uint)bits;
    }

    private static BigInteger Shift(BigInteger value, uint count, bool left)
    {
        while (count > int.MaxValue)
        {
            value = left ? value << int.MaxValue : value >> int.MaxValue;
            count -= int.MaxValue;
        }
        return left ? value << (int)count : value >> (int)count;
    }

    public static Wide shiftLeftWide(Wide n, uint count) => new(Shift(n.Value, count, true));
    public static Wide shiftRightWide(Wide n, uint count) => new(Shift(n.Value, count, false));

    public static Wide signedWide(Wide n, uint width)
    {
        if (width == 0) return new(BigInteger.Zero);
        if (n.Value.GetBitLength() < width) return new(n.Value);
        var sign = Shift(BigInteger.One, width - 1, true);
        return new(((n.Value + sign) & ((sign << 1) - 1)) - sign);
    }

    public static Wide unsignedWide(Wide n, uint width)
    {
        if (n.Value.Sign >= 0 && n.Value.GetBitLength() <= width) return new(n.Value);
        return new(n.Value & (Shift(BigInteger.One, width, true) - 1));
    }
}
