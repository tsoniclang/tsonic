using System;
using System.Globalization;
using System.Numerics;
using System.Text;

namespace Tsonic.Runtime;

internal static class StringFormat
{
    internal static string Character(uint code) => new Rune((int)code).ToString();
    internal static string Of(bool value) => value ? "true" : "false";
    internal static string Of<T>(T value) where T : IBinaryInteger<T> =>
        value.ToString(null, CultureInfo.InvariantCulture);

    internal static string Of(double value) => Real(BitConverter.DoubleToUInt64Bits(value), 52);
    internal static string Of(float value) => Real(BitConverter.SingleToUInt32Bits(value), 23);
    internal static string Of(Half value) => Real(BitConverter.HalfToUInt16Bits(value), 10);
    internal static string Brain(ushort bits) => Real(bits, 7);

    private static string Real(ulong bits, int width)
    {
        Span<char> digits = stackalloc char[32];
        int count = NumberText.Write(digits, bits, width);
        return new string(digits[..count]);
    }
}
