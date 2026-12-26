using System;
using System.Threading.Tasks;

namespace Tsonic.Generated;

internal partial struct Job<T, Policy> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    // Only the owner loop accesses the native result. A host sees the converted value.
    internal Task<TResult> Publish<TResult>(Func<T, TResult> convert, bool transfer = false)
    {
        var flow = Detach();
        var promise = new TaskCompletionSource<TResult>();
        var pending = flow.Dispatcher.Publications;
        void Complete()
        {
            if (!pending.Remove(flow)) return;
            try
            {
                T value = flow.Read();
                TResult result;
                try { result = convert(value); }
                catch { Policy.End(ref value); throw; }
                if (!transfer) Policy.End(ref value);
                promise.SetResult(result);
            }
            catch (Exception error) { promise.SetException(error); }
        }
        pending.Add(flow, () => promise.TrySetCanceled());
        if (flow.Ready) Complete();
        else flow.Listen(Complete);
        return promise.Task;
    }
}
