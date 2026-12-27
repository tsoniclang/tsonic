namespace Tsonic.Generated;

// An empty owner is the representation after transfer and before construction.
internal partial struct Owner
{
    static partial void Forget(nint address);
    // The owner holds one aligned allocation until Take or End. A moved owner has a null pointer.
    private unsafe void* pointer;

    internal static Owner Create<T>(uint alignment = 1) where T : unmanaged { unsafe { return new Owner { pointer = Allocation.Object((nuint)sizeof(T), alignment) }; } }
    // A large object's descriptor and payload share one aligned allocation.
    // The first word is the typed descriptor's sole pointer field.
    internal static Owner CreateBlock(nuint bytes, uint alignment)
    {
        nuint header = alignment < 8 ? 8u : alignment;
        if (bytes > nuint.MaxValue - header) global::System.Environment.FailFast("Tsonic storage exhausted");
        unsafe
        {
            byte* block = (byte*)Allocation.Object(header + bytes, alignment);
            *(byte**)block = block + header;
            return new Owner { pointer = block };
        }
    }

    internal readonly ref T Data<T>() where T : unmanaged { unsafe { return ref *(T*)pointer; } }

    internal Owner Take()
    {
        Owner result = this;
        unsafe { pointer = null; }
        return result;
    }

    internal void Set(Owner next)
    {
        End();
        this = next;
    }

    internal void End()
    {
        unsafe
        {
            void* previous = pointer;
            pointer = null;
            Forget((nint)previous);
            Allocation.FreeObject(previous);
        }
    }

    internal readonly bool Same(in Owner other) { unsafe { return pointer == other.pointer; } }
}
