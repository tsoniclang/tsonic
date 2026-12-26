using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// Only for addresses into unmanaged blocks and synchronous activation records.
// The verifier establishes the origin and lifetime of the selected referent.
internal readonly struct Address<T> where T : unmanaged
{
    // The referent stays live until the last use of this loan.
    private unsafe readonly T* pointer;
    // The referent stays live until the last use of this loan.
    internal Address(in T value) { unsafe { pointer = (T*)Unsafe.AsPointer(in value); } }
    // The referent stays live until the last use of this loan.
    internal ref T Value { get { unsafe { return ref *pointer; } } }
}

internal static class Address
{
    internal static Address<T> Of<T>(in T value) where T : unmanaged => new(in value);
}

// A read union may have wider storage than the actual arm being lent.
// Only the verified arm type is dereferenced at the saved address.
internal readonly partial struct UnionLoan
{
    // Absence has no observable data. All read loans share the same
    // immutable, addressable zero, even when the descriptor has no address.
    internal static readonly byte Absent = 0;
    internal readonly uint Tag;
    private readonly bool inline;
    private readonly nuint payload;
    // The referent stays live until the last use of this loan.
    private unsafe void* address => inline ? throw new System.InvalidOperationException() : (void*)payload;
    internal readonly partial struct Delivery {}
    internal readonly Delivery delivery;

    // The referent stays live until the last use of this loan.
    private unsafe UnionLoan(uint tag, void* address)
    {
        Tag = tag;
        payload = (nuint)address;
        inline = false;
        delivery = default;
    }

    // The referent stays live until the last use of this loan.
    internal static UnionLoan Of<T>(uint tag, in T value) where T : unmanaged { unsafe { return new(tag, Unsafe.AsPointer(in value)); } }

    // A scalar widened on its own may be the result of a native call.
    // Store its bits in the address word. A whole lent union still has
    // a stable payload and uses the same typed read at projection.
    // The referent stays live until the last use of this loan.
    private unsafe UnionLoan(uint tag, nuint bits) : this(tag, null)
    {
        payload = bits;
        inline = true;
    }

    internal static UnionLoan Scalar<T>(uint tag, T value) where T : unmanaged
    {
        // The closed scalar fits in the inline word before reinterpretation.
        if (Unsafe.SizeOf<T>() > global::System.IntPtr.Size) throw new System.InvalidOperationException();
        nuint bits = 0;
        Unsafe.As<nuint, T>(ref bits) = value;
        return new(tag, bits);
    }

    internal T Read<T>() where T : unmanaged
    {
        if (!inline) return As<T>();
        // The closed scalar fits in the inline word before reinterpretation.
        if (Unsafe.SizeOf<T>() > global::System.IntPtr.Size) throw new System.InvalidOperationException();
        nuint bits = payload;
        return Unsafe.As<nuint, T>(ref bits);
    }

    // The referent stays live until the last use of this loan.
    internal ref readonly T As<T>() where T : unmanaged { unsafe { return ref *(T*)address; } }
}
