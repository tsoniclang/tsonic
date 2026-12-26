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
    private readonly bool inline;
    private readonly nuint payload;
    private void* address => inline ? throw new System.InvalidOperationException() : (void*)payload;
    internal readonly partial struct Delivery {}
    internal readonly Delivery delivery;

    private UnionLoan(uint tag, void* address)
    {
        Tag = tag;
        payload = (nuint)address;
        inline = false;
        delivery = default;
    }

    internal static UnionLoan Of<T>(uint tag, in T value) where T : unmanaged =>
        new(tag, Unsafe.AsPointer(in value));

    // A scalar widened on its own may be the result of a native call.
    // Store its bits in the address word. A whole lent union still has
    // a stable payload and uses the same typed read at projection.
    private UnionLoan(uint tag, nuint bits) : this(tag, null)
    {
        payload = bits;
        inline = true;
    }

    internal static UnionLoan Scalar<T>(uint tag, T value) where T : unmanaged
    {
        if (sizeof(T) > sizeof(nuint)) throw new System.InvalidOperationException();
        nuint bits = 0;
        Unsafe.As<nuint, T>(ref bits) = value;
        return new(tag, bits);
    }

    internal T Read<T>() where T : unmanaged
    {
        if (!inline) return As<T>();
        if (sizeof(T) > sizeof(nuint)) throw new System.InvalidOperationException();
        nuint bits = payload;
        return Unsafe.As<nuint, T>(ref bits);
    }

    internal ref readonly T As<T>() where T : unmanaged => ref *(T*)address;
}
