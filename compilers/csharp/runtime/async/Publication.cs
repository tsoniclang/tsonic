using System;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

internal partial struct Job<T, Policy> where T : struct where Policy : struct, ReleaseItem<T>
{
    // Conversion and release stay on the owner, including a ready result.
    internal Task<TResult> Publish<TResult>(Action<Root, bool> admit, Func<T, TResult> convert, bool transfer = false)
    {
        var flow = Detach();
        var promise = new TaskCompletionSource<TResult>();
        bool consumed = false;

        bool? Poll(Wake wake)
        {
            bool? ready = flow.Poll(wake);
            if (ready != true) { return ready; }
            consumed = true;
            try
            {
                T value = flow.Read();
                TResult result;
                try { result = convert(value); }
                catch { flow.Release(ref value); throw; }
                if (!transfer) { flow.Release(ref value); }
                promise.SetResult(result);
            }
            catch (Exception error) { promise.SetException(error); }
            return true;
        }

        void Close()
        {
            if (consumed) { return; }
            try { flow.Close(); }
            finally { promise.TrySetCanceled(); }
        }

        new Root(Poll, Close).Start(admit, true);
        return promise.Task;
    }
}
