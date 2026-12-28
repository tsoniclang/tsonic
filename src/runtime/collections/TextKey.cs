using System;

namespace Tsonic.Generated;

internal readonly struct TextKey : KeyPolicy<Text>
{
    public static bool Releases => false;
    public static uint Hash(Text key) => Text.KeyHash(key);
    public static bool Equal(Text first, Text second) => Text.Equal(first, second);
    public static void End(ref Text key) {}
}

internal partial struct Text
{
    internal static uint KeyHash(Text key) => unchecked((uint)string.GetHashCode(key.Data));
}
