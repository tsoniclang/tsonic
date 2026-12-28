#nullable enable
using System;
using System.Threading;

namespace Tsonic.Generated;

internal sealed class Alarm
{
    private readonly uint delay;
    private Timer? timer;
    private Action<Fault?>? signal;
    private bool remainder;

    private Alarm(uint delay) => this.delay = delay;

    internal static Job<Unit, PlainItems<Unit>> Start(uint milliseconds, bool referenced)
    {
        var alarm = new Alarm(milliseconds);
        return Registration.Start(alarm.Register, alarm.Stop, referenced ? null : static () => false);
    }

    private void Register(Action<Fault?> resume)
    {
        if (delay == 0) { resume(null); return; }
        lock (this)
        {
            signal = resume;
            // UInt32.MaxValue is the Timer infinite sentinel.
            remainder = delay == uint.MaxValue;
            timer = new Timer(Fire, null, remainder ? delay - 1 : delay, uint.MaxValue);
        }
    }

    private void Fire(object? state)
    {
        Action<Fault?>? resume;
        lock (this)
        {
            if (timer == null) return;
            if (remainder)
            {
                remainder = false;
                timer.Change(1, Timeout.Infinite);
                return;
            }
            resume = signal;
            signal = null;
        }
        resume?.Invoke(null);
    }

    private void Stop()
    {
        lock (this)
        {
            signal = null;
            timer?.Dispose();
            timer = null;
        }
    }
}
