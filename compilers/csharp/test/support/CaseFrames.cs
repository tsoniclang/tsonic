#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;

internal sealed class CaseExecutor : IDisposable
{
    internal void enter(Action<CaseExecutor> job) => job(this);
    internal void close() => CaseFrames.Drain();
    public void Dispose() => close();
}

// The clients run one case at a time, including those on a worker thread.
// Producers mark a ticket under the lock. Only the caller touches delegates.
internal static class CaseFrames
{
    private sealed class Frame(Func<int> poll, Action end, bool independent)
    {
        internal readonly Func<int> Poll = poll;
        internal readonly Action End = end;
        internal readonly bool Independent = independent;
        internal bool Queued;
        internal bool Foreign;
        internal bool Running;
        internal bool Stopped;

        internal void Close()
        {
            try { End(); }
            finally
            {
                try { (End.Target as IDisposable)?.Dispose(); }
                finally { (Poll.Target as IDisposable)?.Dispose(); }
            }
        }
    }

    private static readonly object gate = new();
    private static readonly Dictionary<int, Frame> frames = new();
    private static readonly Queue<int> marked = new();
    private static int issued;

    internal static int registerFrame(Func<int> poll, Action end, bool independent, CaseExecutor executor)
    {
        ArgumentNullException.ThrowIfNull(executor);
        return Enqueue(new Frame(poll, end, independent));
    }

    internal static void Next(Action resume)
    {
        Enqueue(new Frame(() => { resume(); return 1; }, static () => {}, false));
    }

    private static int Enqueue(Frame frame)
    {
        int ticket = checked(++issued);
        lock (gate) { frames.Add(ticket, frame); }
        wakeFrame(ticket);
        return ticket;
    }

    internal static void wakeFrame(int ticket)
    {
        lock (gate)
        {
            if (!frames.TryGetValue(ticket, out var frame) || frame.Queued) { return; }
            frame.Queued = true;
            marked.Enqueue(ticket);
            Monitor.Pulse(gate);
        }
    }

    internal static void stopFrame(int ticket, CaseExecutor executor)
    {
        ArgumentNullException.ThrowIfNull(executor);
        Retire(ticket);
    }

    private static void Retire(int ticket)
    {
        Frame? frame;
        lock (gate)
        {
            if (!frames.TryGetValue(ticket, out frame)) { return; }
            if (frame.Running) { frame.Stopped = true; return; }
            frames.Remove(ticket);
        }
        frame.Close();
    }

    private static bool Next(out int ticket, out Frame frame)
    {
        lock (gate)
        {
            for (;;)
            {
                while (marked.TryDequeue(out ticket))
                {
                    if (!frames.TryGetValue(ticket, out frame!)) { continue; }
                    frame.Queued = false;
                    return true;
                }
                bool live = false;
                bool foreign = false;
                foreach (var item in frames.Values)
                {
                    live |= item.Independent;
                    foreign |= item.Foreign;
                }
                if (!live) { frame = null!; return false; }
                if (!foreign) { throw new InvalidOperationException("Case waiting without a producer"); }
                Monitor.Wait(gate);
            }
        }
    }

    internal static void Drain()
    {
        try
        {
            while (Next(out int ticket, out var frame))
            {
                frame.Running = true;
                int result;
                try { result = frame.Poll(); }
                finally { frame.Running = false; }
                frame.Foreign = result == -1;
                if (result == 1 || frame.Stopped) { Retire(ticket); }
            }
        }
        finally
        {
            // A background root alone cannot keep a case running.
            while (frames.Count != 0)
            {
                using var keys = frames.Keys.GetEnumerator();
                keys.MoveNext();
                Retire(keys.Current);
            }
        }
    }
}
