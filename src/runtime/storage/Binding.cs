using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// A borrow of this descriptor never owns the referenced storage.
internal unsafe struct Binding : PendingAction
{
    internal readonly uint Target;
    private void* payload;
    private delegate* managed<ref Pending, void> finish;
    private bool allocated;

    internal Binding(uint target) { Target = target; }
    internal readonly ref T Data<T>() where T : unmanaged => ref *(T*)payload;

    internal static Binding Borrow<T>(uint delivery, in T value) where T : unmanaged =>
        new Binding(delivery) { payload = Unsafe.AsPointer(in value) };

    internal static Binding Box<T, Action>(uint delivery, T value)
        where T : unmanaged where Action : struct, PendingAction
    {
        T* block = Allocation.Create<T>(1);
        *block = value;
        return new Binding(delivery) { payload = block, finish = &Work<Action>.Dispatch, allocated = true };
    }

    internal static Binding Local<T>(uint target, ref T frame, T value) where T : unmanaged, PendingAction
    {
        frame = value;
        return new Binding(target) { payload = Unsafe.AsPointer(ref frame), finish = &Work<T>.Dispatch };
    }

    internal static Binding Create<T>(uint target, T value) where T : unmanaged, PendingAction =>
        Box<T, T>(target, value);

    internal T Consume<T>() where T : unmanaged
    {
        T value = Data<T>();
        ReleaseStorage();
        return value;
    }

    private void ReleaseStorage()
    {
        if (allocated) Allocation.Free(payload);
        this = default;
    }

    public static void Step(ref Pending pending)
    {
        ref var value = ref pending.Data<Binding>();
        if (pending.Advance() == 0 && value.finish != null)
        {
            pending.Push(value.finish, value.payload);
            return;
        }
        value.ReleaseStorage();
        pending.Pop();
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
        if (old.finish != null) Work<Binding>.Run(ref old);
    }
}
