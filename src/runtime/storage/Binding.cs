using System.Runtime.InteropServices;
using System.Runtime.CompilerServices;

namespace Tsonic.Generated;

// A borrow of this descriptor never owns the referenced storage.
internal struct Binding : PendingAction
{
    internal const ulong NativeTag = 1UL << 32;
    internal const ulong DelegateTag = 2UL << 32;
    internal readonly ulong Key;
    internal readonly uint Target => (uint)Key;
    internal uint Length;
    // The tag selects the payload layout. A borrowed payload stays live through dispatch.
    internal readonly nint Start { get { unsafe { return (nint)payload; } } }
    private unsafe void* payload;

    internal static Binding Range(uint delivery, nint start, uint length) { unsafe { return new Binding(delivery) { payload = (void*)start, Length = length }; } }

    private unsafe delegate* managed<ref Pending, void> finish;
    private bool allocated;

    internal Binding(uint target) { Key = target; }
    private Binding(ulong key) { Key = key; }
    internal static Binding Native(uint external) => new(NativeTag | external);

    // An owned delegate whose target implements IDisposable transfers
    // disposal to the binding. The handle is not an address into the GC heap.
    internal static Binding Import(System.Delegate function) => Pin(function, true);
    internal static Binding Lend(System.Delegate function) => Pin(function, false);

    private static Binding Pin(System.Delegate function, bool owned)
    {
        System.ArgumentNullException.ThrowIfNull(function);
        if (owned && function.Target is CallbackOwner owner && function.GetInvocationList().Length == 1)
            return owner.Transfer();
        var handle = GCHandle.Alloc(function);
        try
        {
            unsafe
            {
                var value = Allocation.Create<GCHandle>(1);
                *value = handle;
                return new Binding(DelegateTag) { payload = value, finish = owned ? &ReleaseDelegate : &ReleaseLoan, allocated = true };
            }
        }
        catch { handle.Free(); throw; }
    }

    internal readonly T Function<T>() where T : System.Delegate => (T)Data<GCHandle>().Target!;

    private static void ReleaseLoan(ref Pending pending)
    {
        pending.Data<GCHandle>().Free();
        pending.Pop();
    }

    private static void ReleaseDelegate(ref Pending pending)
    {
        ref var handle = ref pending.Data<GCHandle>();
        var function = (System.Delegate)handle.Target!;
        handle.Free();
        pending.Pop();
        try { (function.Target as System.IDisposable)?.Dispose(); }
        catch (Fault error) { pending.Error = error; }
    }
    internal readonly ref T Data<T>() where T : unmanaged { unsafe { return ref *(T*)payload; } }

    internal static Binding Borrow<T>(uint delivery, in T value) where T : unmanaged { unsafe { return new Binding(delivery) { payload = Unsafe.AsPointer(in value) }; } }

    internal static Binding Box<T, Action>(uint delivery, T value)
        where T : unmanaged where Action : struct, PendingAction
    {
        unsafe
        {
            T* block = Allocation.Create<T>(1);
            // A fresh block holds one T until Consume or the last pending step.
            var binding = Local<T, Action>(delivery, ref *block, value);
            binding.allocated = true;
            return binding;
        }
    }

    internal static Binding Local<T, Action>(uint target, ref T cell, T value)
        where T : unmanaged where Action : struct, PendingAction
    {
        cell = value;
        // The native block or the proven local site stays fixed until the descriptor ends.
        unsafe { return new Binding(target) { payload = Unsafe.AsPointer(ref cell), finish = &Work<Action>.Dispatch }; }
    }

    internal T Consume<T>() where T : unmanaged
    {
        T value = Data<T>();
        ReleaseStorage();
        return value;
    }

    private void ReleaseStorage()
    {
        unsafe { if (allocated) Allocation.Free(payload); }
        this = default;
    }

    public static void Step(ref Pending pending)
    {
        ref var value = ref pending.Data<Binding>();
        unsafe
        {
            if (pending.Advance() == 0 && value.finish != null)
            {
                pending.Push(value.finish, value.payload);
                return;
            }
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
        unsafe { if (old.finish != null) Work<Binding>.Run(ref old); }
    }
}

// A projected interface carried by a temporary cannot lend the address of
// that temporary to a returned union. Preserve its borrowed descriptor.
internal readonly partial struct UnionLoan
{
    internal readonly partial struct Delivery
    {
        internal readonly Binding Value;
        internal Delivery(Binding view) => Value = Binding.Range(view.Target, view.Start, view.Length);
    }
    private unsafe UnionLoan(uint tag, Binding view) : this(tag, null) => delivery = new(view);
    internal static UnionLoan Of(uint tag, in Binding view) => new(tag, view);
    [global::System.Diagnostics.CodeAnalysis.UnscopedRef]
    internal ref Binding Bound
    {
        get
        {
            // Invocation borrows the descriptor. The selected closure may
            // update its environment without taking the descriptor.
            unsafe
            {
                if (address == null) return ref Unsafe.AsRef(in delivery.Value);
                return ref *(Binding*)address;
            }
        }
    }
}

// A provider can unregister inside the callback. Detach at once but
// keep the environment until the active invocation has returned.
internal abstract class CallbackOwner(Binding value, bool owns) : System.IDisposable
{
    private readonly int thread = System.Environment.CurrentManagedThreadId;
    protected Binding binding = value;
    private int active;
    private bool detached;

    private void CheckThread()
    {
        if (thread != System.Environment.CurrentManagedThreadId)
            throw new System.InvalidOperationException("Callback requires the program thread");
    }
    internal Binding Transfer()
    {
        CheckThread();
        if (!owns || detached || active != 0)
            throw new System.InvalidOperationException("Callback cannot transfer its binding");
        detached = true;
        return binding.Take();
    }
    protected void Enter()
    {
        CheckThread();
        if (detached) throw new System.ObjectDisposedException("Callback");
        checked { active++; }
    }
    protected void Leave()
    {
        if (--active == 0 && detached && owns) binding.End();
    }
    public void Dispose()
    {
        CheckThread();
        if (detached) return;
        detached = true;
        if (active == 0 && owns) binding.End();
    }
}
