#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;

namespace Tsonic.Generated;

// Only the dispatch thread consumes actions. An event racing the end of
// the loop either enters the final drain or retains its disposal duty.
internal sealed class Events
{
    private readonly Queue<Action> ready = new();
    private bool stopped;

    internal bool Post(Action resume)
    {
        lock (ready)
        {
            if (stopped) return false;
            ready.Enqueue(resume);
            Monitor.Pulse(ready);
            return true;
        }
    }

    internal void Next()
    {
        Action resume;
        lock (ready)
        {
            while (ready.Count == 0) Monitor.Wait(ready);
            resume = ready.Dequeue();
        }
        resume();
    }

    internal void Finish()
    {
        lock (ready) stopped = true;
        while (ready.TryDequeue(out var resume)) resume();
    }
}
