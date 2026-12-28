#nullable enable
namespace Tsonic.Runtime;

// Part 11 §1. The location belongs to the parent, including across a
// retained projection. No object is allocated for the field itself.
internal struct Interior<T>(T initial)
{
    internal T Value = initial;
    internal delegate void Release(ref T item);
    internal void Retire(Release release)
    {
        T previous = Value;
        Value = default!;
        release(ref previous);
    }
}
