using System;

namespace Tsonic.Generated;

internal readonly struct TextKey : KeyPolicy<Text>
{
    public static uint Hash(Text key) => Text.KeyHash(key);
    public static bool Equal(Text first, Text second) => Text.Compare(first, second) == 0;
    public static void End(ref Text key) => key.End();
}

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    internal static uint KeyHash(Text key)
    {
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe
        {
            if (key.units <= int.MaxValue)
                return unchecked((uint)string.GetHashCode(new ReadOnlySpan<char>(key.Data, (int)key.units)));
        }
        var hash = new HashCode();
        // The text owner keeps the UTF-16 range live for this operation.
        unsafe { for (uint i = 0; i < key.units; ++i) hash.Add(key.Data[i]); }
        return unchecked((uint)hash.ToHashCode());
    }
}
