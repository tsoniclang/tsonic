using System;

public static class frontend_platform_ieee
{
    public static ulong doubleBits(double value) => BitConverter.DoubleToUInt64Bits(value);
    public static uint singleBits(double value) => BitConverter.SingleToUInt32Bits((float)value);
    public static double doubleFrom(ulong bits) => BitConverter.UInt64BitsToDouble(bits);
    public static double singleFrom(uint bits) => BitConverter.UInt32BitsToSingle(bits);
}
