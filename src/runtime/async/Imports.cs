#nullable enable
using System;
using System.Threading.Tasks;

namespace Tsonic.Generated;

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
    internal static Job<T, Policy> Spawn(Func<T> run)
    {
        static T Work(Func<T> operation)
        {
            T result = default;
            bool owned = false;
            try
            {
                Loop.Run(() => { result = operation(); owned = true; });
                return result;
            }
            catch
            {
                if (owned) Policy.End(ref result);
                throw;
            }
        }
        var task = Task.Run(() => Work(run));
        return Import(task, static value => value, true, static value => Policy.End(ref value));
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
