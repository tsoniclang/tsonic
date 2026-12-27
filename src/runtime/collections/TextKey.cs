using System;

namespace Tsonic.Generated;

internal readonly struct TextKey : KeyPolicy<Text>
{
    public static uint Hash(Text key) => Text.KeyHash(key);
    public static bool Equal(Text first, Text second) => Text.SameKey(first, second);
    public static void End(ref Text key) => key.End();
}

// Raw access follows the initialized range and owner rules in text/Text.cs.
internal partial struct Text
{
    internal static bool SameKey(Text first, Text second)
    {
        if (first.units != second.units) return false;
        unsafe
        {
            if (first.Data == second.Data) return true;
            if (first.units > int.MaxValue) return Compare(first, second) == 0;
            int size = (int)first.units;
            return new ReadOnlySpan<char>(first.Data, size).SequenceEqual(new ReadOnlySpan<char>(second.Data, size));
        }
    }

    internal static uint KeyHash(Text key)
    {
        unsafe
        {
            if (key.units <= int.MaxValue)
                return unchecked((uint)string.GetHashCode(new ReadOnlySpan<char>(key.Data, (int)key.units)));
        }
        var hash = new HashCode();
        unsafe { for (uint i = 0; i < key.units; ++i) hash.Add(key.Data[i]); }
        return unchecked((uint)hash.ToHashCode());
    }
}
