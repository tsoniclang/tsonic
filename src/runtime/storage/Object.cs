namespace Tsonic.Generated;

// An empty owner is the representation after transfer and before construction.
internal unsafe struct Owner
{
    private void* pointer;

    internal static Owner Create<T>() where T : unmanaged => new Owner { pointer = Allocation.Create<T>(1) };
    internal readonly ref T Data<T>() where T : unmanaged => ref *(T*)pointer;

    internal Owner Take()
    {
        Owner result = this;
        pointer = null;
        return result;
    }

    internal void Set(Owner next)
    {
        End();
        this = next;
    }

    internal void End()
    {
        void* previous = pointer;
        pointer = null;
        Allocation.Free(previous);
    }

    internal readonly bool Same(in Owner other) => pointer == other.pointer;
}
