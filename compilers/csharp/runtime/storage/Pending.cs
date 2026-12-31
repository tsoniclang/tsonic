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

    internal static void Run<T>(ref T value) => Drive(new Pending(), ref value);

    internal static void Run<Executor, T>(Executor caller, ref T value) =>
        Drive(Pending.On(caller), ref value);

    private static void Drive<T>(Pending pending, ref T value)
    {
        Push(ref pending, ref value);
        pending.Run();
    }
}

internal struct Pending
{
    // Only a demanded traversal owns a caller. Frames remain movable
    // before they enter the traversal and carry no executor themselves.
    private sealed class Owner<Executor>(Executor caller) : Stack<Frame>
    {
        internal readonly Executor Caller = caller;
    }

    internal Fault? Error = null;
    private readonly Stack<Frame> frames;
    public Pending() => frames = new();
    private Pending(Stack<Frame> stack) => frames = stack;
    internal static Pending On<Executor>(Executor caller) => new(new Owner<Executor>(caller));
    internal readonly Executor Caller<Executor>() => frames is Owner<Executor> owner
        ? owner.Caller : throw new System.InvalidOperationException("Release without its executor");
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
