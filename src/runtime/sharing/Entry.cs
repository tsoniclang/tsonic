#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Generated;

// Only an adapter for a declared transferable call may construct an entry.
// Until Thread.Start succeeds the initiating thread owns the input.
internal static class Entry
{
    internal static Task<T> Start<T, Policy>(Func<T> body, Action unstarted)
        where T : unmanaged where Policy : struct, ReleaseItem<T>
    {
        var done = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            var thread = new Thread(() => Run<T, Policy>(body, done));
            thread.Start();
        }
        catch
        {
            unstarted();
            throw;
        }
        return done.Task;
    }

    private static void Run<T, Policy>(Func<T> body, TaskCompletionSource<T> done)
        where T : unmanaged where Policy : struct, ReleaseItem<T>
    {
        T result = default;
        bool owns = false;
        try
        {
            Loop.Run(() =>
            {
                result = body();
                owns = true;
            });
            done.SetResult(result);
        }
        catch (Exception error)
        {
            Exception failure = error;
            if (owns)
            {
                try { Policy.End(ref result); }
                catch (Fault cleanup) { failure = cleanup; }
            }
            done.SetException(failure);
        }
    }
}
