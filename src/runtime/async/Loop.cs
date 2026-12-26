#nullable enable
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Generated;

internal sealed class Loop : SynchronizationContext, IServiceProvider
{
    private readonly CancellationTokenSource ending = new();
    private readonly CancellationToken end;
    private Loop() => end = ending.Token;

    public object? GetService(Type serviceType) => serviceType == typeof(CancellationToken) ? end : null;
    public override SynchronizationContext CreateCopy() => this;
    public override void OperationStarted() => Events.Start();
    public override void OperationCompleted() => Events.Complete();

    public override void Send(SendOrPostCallback callback, object? state)
    {
        if (current != this || end.IsCancellationRequested)
            throw new NotSupportedException("Send requires the live program thread");
        callback(state);
    }

    public override void Post(SendOrPostCallback callback, object? state)
    {
        ArgumentNullException.ThrowIfNull(callback);
        // Cancellation owns provider cleanup. Never dispose a foreign caller's state.
        Events.Post(() => { if (!end.IsCancellationRequested) callback(state); }, external: true);
    }

    [ThreadStatic] private static Loop? current;
    internal new static Loop Current => current ?? throw new InvalidOperationException("Dispatcher required");
    internal readonly Events Events = new();
    internal readonly Dictionary<Flow, Action> Publications = new();
    internal readonly HashSet<Flow> Background = new();

    internal static void Run(Action entry)
    {
        if (current != null) throw new InvalidOperationException("Nested dispatcher");
        var previous = SynchronizationContext.Current;
        var loop = current = new Loop();
        SetSynchronizationContext(loop);
        try
        {
            entry();
            while (loop.Events.Next(loop.Background.Count != 0 || loop.Publications.Count != 0)) { }
        }
        finally
        {
            try
            {
                loop.Events.EndAdmission();
                try { loop.ending.Cancel(); }
                finally
                {
                    try { loop.CloseRemaining(); }
                    finally { loop.Events.Finish(); }
                }
            }
            finally
            {
                current = null;
                SetSynchronizationContext(previous);
                loop.ending.Dispose();
            }
        }
    }

    internal static int MainProgram(Action entry)
    {
        try { Run(entry); return Environment.ExitCode; }
        catch (Fault error) { Uncaught.Print(error); return 1; }
    }

    internal void Join(Flow main)
    {
        try { while (!main.Ready) Events.Next(); }
        catch
        {
            try { main.Close(); }
            catch (Fault error) { Uncaught.Print(error); }
            throw;
        }
        main.Finish();
    }

    internal void Join(Task task)
    {
        if (!task.IsCompleted)
        {
            task.ConfigureAwait(false).GetAwaiter().UnsafeOnCompleted(() => Events.Post(static () => {}));
            while (!task.IsCompleted) Events.Next();
        }
        task.GetAwaiter().GetResult();
    }

    private void CloseRemaining()
    {
        while (Publications.Count != 0)
        {
            using var items = Publications.GetEnumerator();
            items.MoveNext();
            var (flow, cancel) = items.Current;
            Publications.Remove(flow);
            flow.Recipient = null;
            try { flow.Close(); }
            catch (Fault error) { Uncaught.Print(error); }
            finally { cancel(); }
        }
        while (Background.Count != 0)
        {
            using var items = Background.GetEnumerator();
            items.MoveNext();
            var item = items.Current;
            Background.Remove(item);
            item.Recipient = null;
            try { item.Close(); }
            catch (Fault error) { Uncaught.Print(error); }
        }
    }
}
