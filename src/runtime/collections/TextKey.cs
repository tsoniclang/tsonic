using System;

namespace Tsonic.Generated;

internal readonly struct TextKey : KeyPolicy<Text>
{
    public static uint Hash(Text key)
    {
        var hash = new HashCode();
        for (uint i = 0; i < Text.Units(key);)
        {
            uint code = Text.CodeAt(key, i);
            hash.Add(code);
            i += Text.Width(code);
        }
        return unchecked((uint)hash.ToHashCode());
    }

    public static bool Equal(Text first, Text second) => Text.Compare(first, second) == 0;
    public static void End(ref Text key) => key.End();
}
