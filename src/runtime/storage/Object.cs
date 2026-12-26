namespace Tsonic.Generated;

// An empty owner is the representation after transfer and before construction.
internal unsafe struct Owner
{
    private void* pointer;

    internal static Owner Create<T>(uint alignment = 1) where T : unmanaged => new Owner { pointer = Allocation.Object<T>(alignment) };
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
        Allocation.FreeObject(previous);
    }

    internal readonly bool Same(in Owner other) => pointer == other.pointer;
}
