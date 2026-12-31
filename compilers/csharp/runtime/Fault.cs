#nullable enable
using System;

namespace Tsonic.Runtime;

internal sealed partial class Fault : Exception
{
    internal readonly record struct Site(uint Body, uint Operation, string Path, uint Line, uint Column);
    internal Site? Origin { get; private set; }

    internal Fault AtThrow(uint site)
    {
        Origin ??= FaultSites.CheckSite(site);
        return this;
    }
    private readonly Text message;

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    internal static Fault At(uint site, string text) => new(text, site);
    private Fault(string text, uint site) : this(text) { Origin = FaultSites.CheckSite(site); }

    // The filter runs before unwinding a provider's finally blocks.
    internal static bool Capture(Exception error, out Fault saved)
    {
        if (error is OutOfMemoryException) { saved = null!; return false; }
        saved = Text.Snapshot(error);
        return true;
    }

    internal Fault(Text owned, Exception? cause = null, uint? site = null) : base(null, cause)
    {
        message = owned;
        if (site.HasValue) Origin = FaultSites.CheckSite(site.Value);
    }
    internal Fault(string value) : this(Text.Import(value)) {}
    internal Text Read() => message;
    public override string Message => Text.Export(message);
}
