#nullable enable
using System;
using System.Collections.Generic;
using System.Diagnostics;

namespace Tsonic.Generated;

// Only the executor adds, cancels and expires timers. A ticket can still
// be revoked between the due report and its turn on the ready queue.
internal sealed partial class Events
{
    private sealed record Alarm(long Due, ulong Order, Action<Fault?> Report);
    private readonly SortedSet<Alarm> alarms = new(Comparer<Alarm>.Create((a, b) =>
        a.Due == b.Due ? a.Order.CompareTo(b.Order) : a.Due.CompareTo(b.Due)));
    private ulong sequence;

    internal Job<Unit, PlainItems<Unit>> Schedule(uint delay, bool referenced)
    {
        Alarm? item = null;
        void Register(Action<Fault?> report)
        {
            if (delay == 0) { report(null); return; }
            long ticks = checked((long)(((Int128)delay * Stopwatch.Frequency + 999) / 1000));
            item = new(checked(Stopwatch.GetTimestamp() + ticks), checked(sequence++), report);
            alarms.Add(item);
        }
        void Stop()
        {
            if (item != null) alarms.Remove(item);
        }
        return Registration.Start(Register, Stop, referenced ? null : static () => false);
    }

    partial void Expire(ref int timeout)
    {
        while (alarms.Min is { } item)
        {
            long left = item.Due - Stopwatch.GetTimestamp();
            if (left > 0)
            {
                long rate = Stopwatch.Frequency;
                Int128 ms = ((Int128)left * 1000 + rate - 1) / rate;
                timeout = ms > int.MaxValue ? int.MaxValue : (int)ms;
                return;
            }
            alarms.Remove(item);
            item.Report(null);
        }
    }
}
