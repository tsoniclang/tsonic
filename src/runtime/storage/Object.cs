namespace Tsonic.Generated;

// An empty owner is the representation after transfer and before construction.
internal unsafe struct Owner<T> where T : unmanaged
{
    private T* pointer;

    internal static Owner<T> Create() => new Owner<T> { pointer = Allocation.Create<T>(1) };
    internal readonly ref T Data => ref *pointer;

    internal Owner<T> Take()
    {
        Owner<T> result = this;
        pointer = null;
        return result;
    }

    internal void Set(Owner<T> next)
    {
        End();
        this = next;
    }

    internal void End()
    {
        T* previous = pointer;
        pointer = null;
        Allocation.Free(previous);
    }

    internal readonly bool Same(in Owner<T> other) => pointer == other.pointer;
}
