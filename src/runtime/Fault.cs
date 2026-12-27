#nullable enable
using System;

namespace Tsonic.Generated;

// One immutable claim belongs to the exception throughout its managed
// lifetime. Reads may outlive the exception, so each receives a claim.
internal sealed class Fault : Exception
{
    private Text message;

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
