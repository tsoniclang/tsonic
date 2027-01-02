#nullable enable
using System;

namespace Tsonic.Runtime;

// The value of void where a type argument stands: Function<int, Unit>, Job<Unit, …>.
internal readonly struct Unit {}

// The base of every function value. The object is its own entry of the work list, so a chain of functions ends without
// recursion and without another object.
internal abstract class Callable : Frame
{
    public uint Next { get; set; }

    // True if a capture has something to end.
    internal virtual bool Releases => false;
    public virtual void Step(ref Pending pending) => pending.Pop();

    // The function leaves its place before its captures end. A second end finds nothing.
    internal static void End<F>(ref F value, object? caller = null) where F : Callable?
    {
        var function = value;
        value = null!;
        if (function is not { Releases: true }) return;
        var pending = Pending.On(caller);
        pending.Push(function);
        pending.Run();
    }

    internal static void Push<F>(ref Pending pending, ref F value) where F : Callable?
    {
        var function = value;
        value = null!;
        if (function is { Releases: true }) pending.Push(function);
    }
}

// The policy of a container whose elements are functions.
internal struct CallableItems<F> : Items<F> where F : Callable
{
    private object? caller;
    public readonly bool Releases => true;
    public readonly bool Called => true;
    public void Enter(object caller) => this.caller = caller;
    public readonly F Copy(F value) => throw new InvalidOperationException("Copy of a value that only moves");
    public readonly void Release(ref F value) => Callable.End(ref value, caller);
}

// A function or an interface value behind a delegate of C#. A provider can unregister inside the callback. Detach at once
// but keep the value until the active invocation has returned.
internal abstract class CallbackOwner(bool owns) : IDisposable
{
    private readonly int thread = System.Environment.CurrentManagedThreadId;
    private int active;
    private bool detached;

    // The end of the value behind it.
    protected abstract void End();

    private void CheckThread()
    {
        if (thread != System.Environment.CurrentManagedThreadId)
            throw new InvalidOperationException("Callback requires the program thread");
    }

    // The value leaves the delegate and belongs to the program again.
    protected void Detach()
    {
        CheckThread();
        if (!owns || detached || active != 0)
            throw new InvalidOperationException("Callback cannot transfer its value");
        detached = true;
    }

    protected void Enter()
    {
        CheckThread();
        if (detached) throw new ObjectDisposedException("Callback");
        checked { active++; }
    }

    protected void Leave()
    {
        if (--active == 0 && detached && owns) End();
    }

    public void Dispose()
    {
        CheckThread();
        if (detached) return;
        detached = true;
        if (active == 0 && owns) End();
    }
}

internal abstract class FunctionOwner<F>(F value, bool owns) : CallbackOwner(owns) where F : Callable
{
    protected F target = value;

    protected override void End() => Callable.End(ref target);

    internal F Transfer()
    {
        Detach();
        return global::Tsonic.Runtime.Transfer.Take(ref target);
    }

    // The function inside of a delegate that this program made, or null for any other delegate.
    internal static F? Of(Delegate function)
    {
        ArgumentNullException.ThrowIfNull(function);
        return function.Target is FunctionOwner<F> owner && function.GetInvocationList().Length == 1
            ? owner.Transfer()
            : null;
    }
}

// A delegate of C# as a function of the program. An owner disposes the target of the delegate at its end.
internal static class ImportedEnd
{
    internal static void Step(Delegate function, ref Pending pending)
    {
        pending.Pop();
        try { (function.Target as IDisposable)?.Dispose(); }
        catch (Exception error) when (Fault.Capture(error, out var fault)) { pending.Error = fault; }
    }
}
