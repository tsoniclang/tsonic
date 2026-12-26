using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

internal interface EnvironmentEnd<T> where T : unmanaged
{
    static abstract void End(ref T value);
}

// A borrow of this descriptor never owns the referenced storage.
internal unsafe struct Binding
{
    internal readonly uint Target;
    private void* payload;
    private delegate* managed<void*, void> finish;

    internal Binding(uint target) { Target = target; }

    internal readonly ref T Data<T>() where T : unmanaged => ref *(T*)payload;

    internal static Binding Borrow<T>(uint delivery, in T value) where T : unmanaged =>
        new Binding(delivery) { payload = Unsafe.AsPointer(in value) };

    // Only a concrete value with no release actions can use this form.
    internal static Binding Box<T>(uint delivery, T value) where T : unmanaged
    {
        T* block = Allocation.Create<T>(1);
        *block = value;
        return new Binding(delivery) { payload = block, finish = &Allocation.Free };
    }

    internal static Binding Local<T>(uint target, ref T frame, T value)
        where T : unmanaged, EnvironmentEnd<T>
    {
        frame = value;
        return new Binding(target) { payload = Unsafe.AsPointer(ref frame), finish = &Release<T> };
    }

    internal static Binding Create<T>(uint target, T value) where T : unmanaged, EnvironmentEnd<T>
    {
        T* block = Allocation.Create<T>(1);
        *block = value;
        return new Binding(target) { payload = block, finish = &Destroy<T> };
    }

    private static void Release<T>(void* data) where T : unmanaged, EnvironmentEnd<T>
    {
        T.End(ref *(T*)data);
    }

    private static void Destroy<T>(void* data) where T : unmanaged, EnvironmentEnd<T>
    {
        try { Release<T>(data); }
        finally { Allocation.Free(data); }
    }

    internal Binding Take()
    {
        var old = this;
        this = default;
        return old;
    }

    internal void Set(Binding value)
    {
        End();
        this = value;
    }

    internal void End()
    {
        var old = Take();
        if (old.finish != null) old.finish(old.payload);
    }
}
