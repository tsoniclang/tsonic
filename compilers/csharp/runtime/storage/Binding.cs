#nullable enable
using System;

namespace Tsonic.Runtime;

// An interface value. The key selects a closed call. A loan retains its actual location.
// Only an owning binding schedules the payload or disposes the target.
internal struct Binding : IStored<Binding>, PendingAction
{
    void IStored<Binding>.Release(ref Binding value, object? caller) => value.End(caller);
    Binding IStored<Binding>.Copy(in Binding value) => Ask.Moved<Binding>();

    internal const ulong DelegateTag = 2UL << 32;
    internal readonly ulong Key;
    private readonly object? payload;
    private readonly bool owns;

    private Binding(ulong key, object? payload = null, bool owns = false)
    {
        Key = key;
        this.payload = payload;
        this.owns = owns;
    }
    internal static Binding Range<T>(uint delivery, T range) where T : struct => new(delivery, range);
    internal readonly T Range<T>() => (T)payload!;

    internal static Binding Import(Delegate function)
    {
        ArgumentNullException.ThrowIfNull(function);
        if (function.Target is BindingOwner owner && function.GetInvocationList().Length == 1)
            return owner.Transfer();
        return new(DelegateTag, function, true);
    }

    internal readonly T Function<T>() where T : Delegate => (T)payload!;
    internal readonly Loan<T> Place<T>() => new((Location<T>)payload!);
    internal readonly ref T Data<T>() => ref ((Location<T>)payload!).Value;
    internal static Binding Borrow<T>(uint delivery, Loan<T> value) => new(delivery, value.Source);

    internal static Binding Box<T, Action>(uint delivery, T value)
        where Action : struct, PendingAction => new(delivery, new Frame<T, Action>(value), true);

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

    internal void End(object? caller = null)
    {
        if (owns) Work<Binding>.Run(caller, ref this);
        else this = default;
    }
}

internal abstract class BindingOwner(Binding value, bool owns) : CallbackOwner(owns)
{
    protected Binding binding = value;

    protected override void End() => binding.End();

    internal Binding Transfer()
    {
        Detach();
        return binding.Take();
    }
}
