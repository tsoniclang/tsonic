#nullable enable
using System;

namespace Tsonic.Runtime;

internal readonly struct ErrorValue
{
    internal Fault Exception { get; }
    private ErrorValue(Fault error) => Exception = error;
    internal static ErrorValue Hold(Fault error) => new(error);
    internal static ErrorValue Create(string owned) => Hold(new Fault(owned));
    internal static string Read(ErrorValue value) => value.Exception.Read();
    internal static ErrorValue Import(Exception error, string? site = null) => Hold(StringBoundary.Snapshot(error, site));
    internal static ErrorValue? Optional(Exception? error) => error == null ? null : Import(error);
    internal readonly Exception Export() => new Exception(Exception.Message);

    internal Fault Raise() => Exception;
}
