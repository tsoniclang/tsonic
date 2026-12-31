#nullable enable
using System;

namespace Tsonic.Runtime;

internal sealed partial class Fault : Exception
{
    internal string? Origin { get; private set; }

    internal Fault AtThrow(string site)
    {
        Origin ??= site;
        return this;
    }
    private readonly Text message;

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    internal static Fault At(string text, string? site = null) => new(Text.Import(text), site: site);

    // The filter runs before unwinding a provider's finally blocks.
    internal static bool Capture(Exception error, out Fault saved)
    {
        if (error is OutOfMemoryException) { saved = null!; return false; }
        saved = Text.Snapshot(error);
        return true;
    }

    internal Fault(Text owned, Exception? cause = null, string? site = null) : base(null, cause)
    {
        message = owned;
        Origin = site;
    }
    internal Fault(string value) : this(Text.Import(value)) {}
    internal Text Read() => message;
    public override string Message => Text.Export(message);
}
