using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// Only for addresses into unmanaged blocks and synchronous activation records.
// The verifier establishes the origin and lifetime of the selected referent.
internal readonly unsafe struct Address<T> where T : unmanaged
{
    private readonly T* pointer;
    internal Address(in T value) => pointer = (T*)Unsafe.AsPointer(in value);
    internal ref T Value => ref *pointer;
}

internal static class Address
{
    internal static Address<T> Of<T>(in T value) where T : unmanaged => new(in value);
}
