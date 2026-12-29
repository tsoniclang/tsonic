#nullable enable
using System;
using Tsonic.Native;

namespace Tsonic.Platform;

// A claim is an ordinary strong reference. The opaque object stays
// owned by its host. Releasing the claim cannot dispose a host resource.
public sealed class Handle : Owner
{
    private object? reference;
    internal Handle(object value) => reference = value ?? throw new ArgumentNullException(nameof(value));
    public Handle clone() => new(reference ?? throw new ObjectDisposedException(nameof(Handle)));
    public override void Dispose() => reference = null;
}
