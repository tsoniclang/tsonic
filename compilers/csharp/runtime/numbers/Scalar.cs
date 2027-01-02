#nullable enable
using System.Text;

namespace Tsonic.Runtime;

internal static class Scalar
{
    internal static byte Code8(Rune scalar, string? site = null) =>
        scalar.Value <= 0x7f ? (byte)scalar.Value : throw Fault.At(Messages.ConversionRange, site);

    internal static ushort Code16(Rune scalar, string? site = null) =>
        scalar.Value <= 0xffff ? (ushort)scalar.Value : throw Fault.At(Messages.ConversionRange, site);

    internal static Rune FromCode(uint code, string? site = null) =>
        Rune.TryCreate(code, out var scalar) ? scalar : throw Fault.At(Messages.ConversionRange, site);
}
