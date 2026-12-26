#nullable enable
namespace Tsonic.Generated;

internal sealed class Fault : global::System.Exception
{
    internal sealed class Cell
    {
        internal Fault Item;
        internal Cell(Fault value) => Item = value;
    }

    internal readonly string[]? Chunks;
    internal Fault(string message) : base(message) {}
    internal Fault(string[] parts) : base(parts[0]) { Chunks = parts; }
}
