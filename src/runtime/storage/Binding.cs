#nullable enable
using System;

namespace Tsonic.Generated;

// The key selects a closed call. A loan retains its actual location.
// Only an owning binding schedules the payload or disposes the target.
internal struct Binding : PendingAction
{
    internal const ulong NativeTag = 1UL << 32;
    internal const ulong DelegateTag = 2UL << 32;
    internal readonly ulong Key;
    internal readonly uint Target => (uint)Key;
    private readonly object? payload;
    private readonly bool owns;

    internal Binding(uint target) => Key = target;
    private Binding(ulong key, object? payload = null, bool owns = false)
    {
        Key = key;
        this.payload = payload;
        this.owns = owns;
    }
    internal static Binding Native(uint external) => new(NativeTag | external);
    internal static Binding Range<T>(uint delivery, T range) where T : struct => new(delivery, range);
    internal readonly T Range<T>() => (T)payload!;

    internal static Binding Import(Delegate function)
    {
        ArgumentNullException.ThrowIfNull(function);
        if (function.Target is CallbackOwner owner && function.GetInvocationList().Length == 1)
            return owner.Transfer();
        return new(DelegateTag, function, true);
    }

    internal static Binding Lend(Delegate function)
    {
        ArgumentNullException.ThrowIfNull(function);
        return new(DelegateTag, function);
    }

    internal readonly T Function<T>() where T : Delegate => (T)payload!;
    internal readonly Loan<T> Place<T>() => new((Location<T>)payload!);
    internal readonly ref T Data<T>() => ref ((Location<T>)payload!).Value;
    internal static Binding Borrow<T>(uint delivery, Loan<T> value) => new(delivery, value.Source);

    internal static Binding Capture<T>(uint target, T value) => new(target, new Cell<T>(value));

    internal static Binding Capture<T>(uint target, ref Cell<T>? slot, T value)
    {
        slot ??= new Cell<T>(default!);
        slot.Value = value;
        return new(target, slot);
    }

    internal static Binding Box<T, Action>(uint delivery, T value)
        where Action : struct, PendingAction => new(delivery, new Frame<T, Action>(value), true);

    // Stays proves the prior lifetime ended before this construction.
    internal static Binding Local<T, Action>(uint target, ref Frame? slot, T value)
        where Action : struct, PendingAction
    {
        var cell = (Frame<T, Action>)(slot ??= new Frame<T, Action>(default!));
        cell.Value = value;
        cell.Next = 0;
        return new(target, cell, true);
    }

    internal T Consume<T>()
    {
        ref T slot = ref Data<T>();
        T value = slot;
        slot = default!;
        this = default;
        return value;
    }

    public static void Step(ref Pending pending)
    {
        var value = pending.Data<Binding>().Take();
        pending.Pop();
        if (!value.owns) return;
        if (value.payload is Frame owned) pending.Push(owned);
        else if (value.payload is Delegate function)
        {
            try { (function.Target as IDisposable)?.Dispose(); }
            catch (Exception error) when (Fault.Capture(error, out var fault)) { pending.Error = fault; }
        }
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
        if (owns) Work<Binding>.Run(ref this);
        else this = default;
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
