#nullable enable
namespace Tsonic.Runtime;

// A list of a type that contains itself ends one element after the other on the same stack.
internal readonly struct ListStep<T> : PendingAction
    where T : struct, PendingAction
{
    public static void Step(ref Pending pending)
    {
        ref var value = ref pending.Data<ListBlock<T>>();
        if (value.Count() != 0) { Work<T>.Push(ref pending, ref value.DetachLast()); }
        else { value.End(); pending.Pop(); }
    }
}
