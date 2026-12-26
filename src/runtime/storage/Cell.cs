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

// A read union may have wider storage than the actual arm being lent.
// Only the verified arm type is dereferenced at the saved address.
internal readonly unsafe partial struct UnionLoan
{
    // Absence has no observable data. All read loans share the same
    // immutable, addressable zero, even when the descriptor has no address.
    internal static readonly byte Absent = 0;
    internal readonly uint Tag;
    private readonly void* address;
    internal readonly partial struct Delivery {}
    internal readonly Delivery delivery;

    private UnionLoan(uint tag, void* address)
    {
        Tag = tag;
        this.address = address;
        delivery = default;
    }

    internal static UnionLoan Of<T>(uint tag, in T value) where T : unmanaged =>
        new(tag, Unsafe.AsPointer(in value));

    internal ref readonly T As<T>() where T : unmanaged => ref *(T*)address;
}
