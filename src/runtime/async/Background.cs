#nullable enable
using System;

namespace Tsonic.Generated;

internal static class Background
{
    internal static Action Start(Flow work)
    {
        var loop = work.Dispatcher;
        loop.Background.Add(work);
        work.Listen(() =>
        {
            if (!loop.Background.Contains(work)) return;
            try { work.Finish(); }
            catch (Fault error) { loop.Reject(error); }
            finally { loop.Background.Remove(work); }
        });
        return () =>
        {
            if (Loop.Current != loop) throw new Fault("Stop on a different executor");
            if (!loop.Background.Remove(work)) return;
            work.Recipient = null;
            work.Close();
        };
    }
}
