using System.Text;

namespace Cost;

internal static partial class Hand
{
    private sealed class Writer
    {
        internal readonly StringBuilder Output = new();
        internal void Put(string piece) => Output.Append(piece);
    }

    internal static uint LocalText(int count, string piece)
    {
        var output = new StringBuilder();
        for (int i = 0; i < count; ++i) output.Append(piece);
        return (uint)Encoding.UTF8.GetByteCount(output.ToString());
    }

    internal static uint FieldText(int count, string piece)
    {
        var writer = new Writer();
        for (int i = 0; i < count; ++i) writer.Put(piece);
        return (uint)Encoding.UTF8.GetByteCount(writer.Output.ToString());
    }
}
