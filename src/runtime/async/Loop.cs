#nullable enable
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Tsonic.Generated;

internal sealed class Loop
{
    [ThreadStatic] private static Loop? current;
    internal static Loop Current => current ?? throw new InvalidOperationException("Dispatcher required");
    internal readonly Events Events = new();
    internal readonly Dictionary<Flow, Action> Publications = new();
    internal readonly HashSet<Flow> Background = new();

    internal static void Run(Action entry)
    {
        if (current != null) throw new InvalidOperationException("Nested dispatcher");
        var loop = current = new Loop();
        try
        {
            entry();
            while (loop.Background.Count != 0 || loop.Publications.Count != 0) loop.Events.Next();
        }
        finally
        {
            try
            {
                loop.CloseRemaining();
                loop.Events.Finish();
            }
            finally { current = null; }
        }
    }

    internal static int MainProgram(Action entry)
    {
        try { Run(entry); return 0; }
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
