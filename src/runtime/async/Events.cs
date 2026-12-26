#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;
using System.Diagnostics;

namespace Tsonic.Generated;

// Only the dispatch thread consumes actions. An event racing the end of
// the loop either enters the final drain or retains its disposal duty.
internal sealed class Events
{
    private readonly Queue<Action> ready = new();
    private bool stopped;
    private bool ending;
    private int operations;
    private int batch = -1;
    private long waited;
    internal long IdleNanoseconds() =>
        checked((long)((Int128)Interlocked.Read(ref waited) * 1_000_000_000 / Stopwatch.Frequency));

    internal void Start()
    {
        lock (ready)
        {
            if (ending) throw new InvalidOperationException("Dispatcher ended");
            batch = -1;
            checked { operations++; }
        }
    }

    internal void Complete()
    {
        lock (ready)
        {
            if (operations == 0) throw new InvalidOperationException("Unmatched operation");
            if (--operations == 0) Monitor.Pulse(ready);
        }
    }

    internal void EndAdmission()
    {
        lock (ready) ending = true;
    }

    internal bool Post(Action resume, bool external = false, bool reopen = false)
    {
        lock (ready)
        {
            if (stopped || external && ending) return false;
            if (reopen) batch = -1;
            ready.Enqueue(resume);
            Monitor.Pulse(ready);
            return true;
        }
    }

    internal bool Next(bool required = true, bool seal = false)
    {
        Action resume;
        lock (ready)
        {
            if (required || operations != 0) batch = -1;
            while (true)
            {
                if (!required && operations == 0)
                {
                    // Capture pending reports once. A repeating source cannot
                    // prolong an otherwise finished program by refilling ready.
                    if (batch < 0) batch = ready.Count;
                    if (batch == 0)
                    {
                        if (seal) ending = true;
                        return false;
                    }
                    --batch;
                }
                if (ready.Count != 0) break;
                long start = Stopwatch.GetTimestamp();
                Monitor.Wait(ready);
                Interlocked.Add(ref waited, Stopwatch.GetTimestamp() - start);
            }
            resume = ready.Dequeue();
        }
        resume();
        return true;
    }

    internal void Finish()
    {
        lock (ready) stopped = true;
        while (ready.TryDequeue(out var resume)) resume();
    }
}
