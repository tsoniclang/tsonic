using System.Text;

namespace Tsonic.Runtime;

internal static class StringScalars
{
    // Imports have already checked every surrogate pair.
    internal static bool TryNextScalar(string value, ref uint offset, out Rune scalar)
    {
        if (offset == value.Length)
        {
            scalar = default;
            return false;
        }
        var unit = value[(int)offset];
        if (Rune.TryCreate(unit, out scalar))
        {
            offset += 1U;
            return true;
        }
        scalar = new Rune(unit, value[(int)offset + 1]);
        offset += 2U;
        return true;
    }
}
