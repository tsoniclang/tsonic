namespace Tsonic.Runtime;

internal static class Scalar
{
    internal static byte Code8(uint scalar, uint site) =>
        scalar <= 0x7f ? (byte)scalar : throw Fault.At(site, Messages.ConversionRange);

    internal static ushort Code16(uint scalar, uint site) =>
        scalar <= 0xffff ? (ushort)scalar : throw Fault.At(site, Messages.ConversionRange);

    internal static uint FromCode(uint code, uint site) =>
        code > 0x10ffff || code is >= 0xd800 and <= 0xdfff
            ? throw Fault.At(site, Messages.ConversionRange) : code;
}
