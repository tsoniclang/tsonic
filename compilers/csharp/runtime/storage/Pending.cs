#nullable enable
using System.Collections.Generic;

namespace Tsonic.Runtime;

internal interface PendingAction
{
    static abstract void Step(ref Pending pending);
}

internal interface Frame
{
    uint Next { get; set; }
    void Step(ref Pending pending);
}

// An environment is already a cell. Reuse it for its own release. Other
// consuming edges detach their child before its first observable action.
internal sealed class Frame<T, Action>(T value) : Cell<T>(value), Frame
    where Action : struct, PendingAction
{
    public uint Next { get; set; }
    public void Step(ref Pending pending) => Action.Step(ref pending);
}

internal static class Work<Action> where Action : struct, PendingAction
{
    internal static void Push<T>(ref Pending pending, ref T value)
    {
        pending.Push(new Frame<T, Action>(value));
        value = default!;
    }

    internal static void Run<T>(object? caller, ref T value)
    {
        var pending = Pending.On(caller);
        Push(ref pending, ref value);
        pending.Run();
    }
}

internal struct Pending
{
    internal Fault? Error = null;
    private readonly Stack<Frame> frames;
    // The executor of the body that ends something. Only an end that needs it has one.
    private readonly object? caller;
    private Pending(object? caller)
    {
        frames = new();
        this.caller = caller;
    }
    internal readonly object? Owner => caller;
    internal static Pending On(object? caller) => new(caller);
    internal readonly Executor Caller<Executor>() where Executor : class => (Executor)(caller
        ?? throw new System.InvalidOperationException("Release without its executor"));
    internal readonly ref T Data<T>() => ref ((Cell<T>)frames.Peek()).Value;
    internal readonly uint Advance() => frames.Peek().Next++;
    internal readonly void Push(Frame frame) => frames.Push(frame);
    internal readonly void Pop() => frames.Pop();

    internal void Run()
    {
        while (frames.TryPeek(out var frame)) { frame.Step(ref this); }
        if (Error != null) { throw Error; }
    }
}

// A value of any other type. Its end needs no step of its own.
internal readonly struct EndStep<T> : PendingAction
{
    public static void Step(ref Pending pending)
    {
        try { Ask.End(ref pending.Data<T>(), pending.Owner); }
        catch (Fault error) { pending.Error = error; }
        pending.Pop();
    }
}

// The value leaves the Maybe<T>, and then it ends with its own steps.
internal readonly struct MaybeStep<T, Action> : PendingAction where Action : struct, PendingAction
{
    public static void Step(ref Pending pending)
    {
        ref var value = ref pending.Data<Maybe<T>>();
        if (pending.Advance() == 0 && value.HasValue)
        {
            var item = value.Leave();
            Work<Action>.Push(ref pending, ref item);
        }
        else { pending.Pop(); }
    }
}

// A function in a list or behind an interface. It is its own entry of the work list.
internal readonly struct CallableStep<F> : PendingAction where F : Callable
{
    public static void Step(ref Pending pending)
    {
        ref var value = ref pending.Data<F>();
        if (pending.Advance() == 0) { Callable.Push(ref pending, ref value); }
        else { pending.Pop(); }
    }
}
