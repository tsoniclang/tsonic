#nullable enable
using System;

namespace Tsonic.Runtime;

internal readonly struct ErrorValue
{
    internal Fault Exception { get; }
    private ErrorValue(Fault error) => Exception = error;
    internal static ErrorValue Hold(Fault error) => new(error);
    internal static ErrorValue Create(Text owned) => Hold(new Fault(owned));
    internal static Text Read(ErrorValue value) => value.Exception.Read();
    internal static ErrorValue Import(Exception error) => Hold(Text.Snapshot(error));
    internal static ErrorValue Import(Exception error, uint site) => Hold(Text.Snapshot(error, site));
    internal static ErrorValue? Optional(Exception? error) => error == null ? null : Import(error);
    internal readonly Exception Export() => new Exception(Exception.Message);

    internal Fault Raise() => Exception;
}
