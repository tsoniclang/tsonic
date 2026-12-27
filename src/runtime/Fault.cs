#nullable enable
using System;

namespace Tsonic.Generated;

// One immutable claim belongs to the exception throughout its managed
// lifetime. Reads may outlive the exception, so each receives a claim.
internal sealed class Fault : Exception
{
    internal readonly record struct Site(uint Body, uint Operation, string Path, uint Line, uint Column);
    internal Site? Origin { get; private init; }
    private Text message;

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
    ~Fault() { message.End(); }

    internal Text Read()
    {
        var value = message.Copy();
        GC.KeepAlive(this);
        return value;
    }

    public override string Message
    {
        get
        {
            var value = Text.Export(message);
            GC.KeepAlive(this);
            return value;
        }
    }
}
