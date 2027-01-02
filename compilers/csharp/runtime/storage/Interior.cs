#nullable enable
namespace Tsonic.Runtime;

// Part 11 §1. The location belongs to the parent, including across a
// retained projection. No object is allocated for the field itself.
internal struct Interior<T>(T initial)
{
    internal T Value = initial;
    internal void Retire(object? caller = null)
    {
        T previous = Value;
        Value = default!;
        Ask.End(ref previous, caller);
    }
}
