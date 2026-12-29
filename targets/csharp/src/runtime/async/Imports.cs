#nullable enable
using System;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

// Convert on the owning dispatcher. Detached owners retain their disposal duty.
internal sealed class Imported<T, Policy> : Execution<T, Policy>
    where T : struct where Policy : struct, ReleaseItem<T>
{
    internal async Task<T> Receive<U>(Native<U> wait, Func<U, T> convert, bool fails)
    {
        try
        {
            var result = await wait;
            return convert(result);
        }
        catch (Exception error) when (fails && error is not Closed and not OutOfMemoryException)
        {
            throw Text.Snapshot(error);
        }
    }
}

internal partial struct Job<T, Policy> where T : struct where Policy : struct, ReleaseItem<T>
{
    // LLD 5a. Establish the recipient on the submitting loop. A late
    // result remains owned by Native even after the awaiter has closed.
    internal static Job<T, Policy> Queue(Func<T> run, Action cancel)
    {
        var frame = new Imported<T, Policy>();
        var events = frame.Dispatcher.Events;
        events.Start();
        Task<T> operation;
        try { operation = Task.Run(run); }
        catch { events.Complete(); throw; }
        var wait = new Native<T>(frame, operation, cancel, static value => Policy.End(ref value), events);
        return frame.Attach(frame.Receive(wait, static value => value, true));
    }

    internal static Job<T, Policy> Import<U>(Task<U> operation, Func<U, T> convert, bool fails, Action<U>? dispose = null)
    {
        var frame = new Imported<T, Policy>();
        var wait = new Native<U>(frame, operation, static () => {}, dispose ?? (static _ => {}));
        return frame.Attach(frame.Receive(wait, convert, fails));
    }

    internal static Job<T, Policy> Import<U>(ValueTask<U> operation, Func<U, T> convert, bool fails, Action<U>? dispose = null) =>
        Import(operation.AsTask(), convert, fails, dispose);

    internal static Job<T, Policy> Import(Task operation, bool fails)
    {
        var frame = new Imported<T, Policy>();
        return frame.Attach(frame.Receive(new Native<Unit>(frame, operation), static _ => default(T), fails));
    }

    internal static Job<T, Policy> Import(ValueTask operation, bool fails) =>
        Import(operation.AsTask(), fails);
}
