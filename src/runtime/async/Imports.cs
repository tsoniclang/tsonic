#nullable enable
using System;
using System.Threading.Tasks;

namespace Tsonic.Generated;

// Convert on the owning dispatcher. Detached owners retain their disposal duty.
internal sealed class Imported<T, Policy> : Execution<T, Policy>
    where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    internal async Task<T> Receive<U>(Task<U> operation, Func<U, T> convert, bool fails, Action<U>? dispose = null)
    {
        try
        {
            var result = await new Native<U>(this, operation, static () => {}, dispose ?? (static _ => {}));
            return convert(result);
        }
        catch (Exception error) when (fails && error is not Closed and not OutOfMemoryException)
        {
            throw Text.Snapshot(error);
        }
    }
}

internal partial struct Job<T, Policy> where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    internal static Job<T, Policy> Import<U>(Task<U> operation, Func<U, T> convert, bool fails, Action<U>? dispose = null)
    {
        var frame = new Imported<T, Policy>();
        return frame.Attach(frame.Receive(operation, convert, fails, dispose));
    }

    internal static Job<T, Policy> Import<U>(ValueTask<U> operation, Func<U, T> convert, bool fails, Action<U>? dispose = null) =>
        Import(operation.AsTask(), convert, fails, dispose);

    internal static Job<T, Policy> Import(Task operation, bool fails) =>
        Import(UnitResult(operation), static _ => default(T), fails);

    internal static Job<T, Policy> Import(ValueTask operation, bool fails) =>
        Import(operation.AsTask(), fails);

    private static async Task<Unit> UnitResult(Task operation)
    {
        await operation.ConfigureAwait(false);
        return default;
    }
}
