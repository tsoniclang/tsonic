namespace Tsonic.Generated;

internal partial struct Text
{
    internal static Fault Error(Text source) => new(source);
    internal static Text ErrorText(Fault error) => error.Read();
}
