using System;
using System.Threading.Tasks;

namespace Tsonic.Generated;

// Observe managed results on the owning dispatcher. Supported payloads are
// values or immutable strings, so an abandoned task needs no external release.
internal sealed class Imported<T, Policy> : Execution<T, Policy>
    where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    internal async Task<T> Receive<U>(Task<U> operation, Func<U, T> convert, bool fails)
    {
        try
        {
            var result = await new Native<U>(this, operation, static () => {}, static _ => {});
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
    internal static Job<T, Policy> Import<U>(Task<U> operation, Func<U, T> convert, bool fails)
    {
        var frame = new Imported<T, Policy>();
        return frame.Attach(frame.Receive(operation, convert, fails));
    }

    internal static Job<T, Policy> Import<U>(ValueTask<U> operation, Func<U, T> convert, bool fails) =>
        Import(operation.AsTask(), convert, fails);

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
