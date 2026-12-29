#nullable enable
using System;

namespace Tsonic.Runtime;

// CLR references keep their native identity, including boxed values.
internal readonly struct Managed
{
    internal object? Value { get; }
    private Managed(object? value) => Value = value;
    internal static Managed Wrap(object? value) => new(value);
    internal static Managed? Optional(object? value) => value is null ? null : new Managed(value);
    internal bool Same(Managed other) => ReferenceEquals(Value, other.Value);
}
