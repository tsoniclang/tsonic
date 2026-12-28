#nullable enable
using System;

namespace Tsonic.Generated;

internal sealed class Fault : Exception
{
    internal readonly record struct Site(uint Body, uint Operation, string Path, uint Line, uint Column);
    internal Site? Origin { get; private init; }
    private readonly Text message;
    internal sealed record HostReport(uint? Kind, int? Number, Text? Code, Text Place);
    internal HostReport? Report { get; private init; }

    internal static Fault Host(uint? kind, int? number, Text? code, Text message, Text place)
    {
        if ((!kind.HasValue && (number.HasValue || code.HasValue)) || (number.HasValue && code.HasValue))
            Environment.FailFast("Invalid foreign failure detail");
        return new Fault(message) { Report = new HostReport(kind, number, code, place) };
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    internal static Fault At(uint site, string text) => new(text, site);
    private Fault(string text, uint site) : this(text) { Origin = M0.CheckSite(site); }

    // The filter runs before unwinding a provider's finally blocks.
    internal static bool Capture(Exception error, out Fault saved)
    {
        if (error is OutOfMemoryException) { saved = null!; return false; }
        saved = Text.Snapshot(error);
        return true;
    }

    internal Fault(Text owned, Exception? cause = null) : base(null, cause) { message = owned; }
    internal Fault(string value) : this(Text.Import(value)) {}
    internal Text Read() => message;
    public override string Message => Text.Export(message);
}
