namespace Tsonic.Runtime;

internal static class StringScalars
{
    // Imports have already checked every surrogate pair.
    internal static bool TryNextScalar(string value, ref uint offset, out uint scalar)
    {
        if (offset == value.Length)
        {
            scalar = default;
            return false;
        }
        scalar = (uint)char.ConvertToUtf32(value, (int)offset);
        offset += scalar < 0x10000 ? 1U : 2U;
        return true;
    }
}
