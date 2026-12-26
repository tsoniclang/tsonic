#nullable enable
namespace Tsonic.Generated;

internal static class Background
{
    internal static void Start(Flow work)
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
    }
}
