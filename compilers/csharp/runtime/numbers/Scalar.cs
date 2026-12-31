#nullable enable
namespace Tsonic.Runtime;

internal static class Scalar
{
    internal static byte Code8(uint scalar, string? site = null) =>
        scalar <= 0x7f ? (byte)scalar : throw Fault.At(Messages.ConversionRange, site);

    internal static ushort Code16(uint scalar, string? site = null) =>
        scalar <= 0xffff ? (ushort)scalar : throw Fault.At(Messages.ConversionRange, site);

    internal static uint FromCode(uint code, string? site = null) =>
        code > 0x10ffff || code is >= 0xd800 and <= 0xdfff
            ? throw Fault.At(Messages.ConversionRange, site) : code;
}
