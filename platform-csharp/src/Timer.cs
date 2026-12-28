using System;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Platform;

// A caller registration supplies revocation and owns delivery and liveness.
// Task.Delay uses the CLR monotonic timer queue. No package polling thread.
internal static class Timer
{
    internal static Task Wait(uint delay, CancellationToken revoked)
    {
        if (delay <= int.MaxValue) return Task.Delay((int)delay, revoked);
        return LongWait(delay, revoked);
    }

    private static async Task LongWait(uint delay, CancellationToken revoked)
    {
        var clock = TimeProvider.System;
        var start = clock.GetTimestamp();
        long remaining = delay;
        while (remaining > 0)
        {
            int chunk = (int)Math.Min(remaining, int.MaxValue);
            await Task.Delay(chunk, revoked).ConfigureAwait(false);
            remaining = delay - clock.GetElapsedTime(start).Ticks / TimeSpan.TicksPerMillisecond;
        }
    }
}
