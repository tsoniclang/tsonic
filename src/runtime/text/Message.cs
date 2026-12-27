#nullable enable
using System;

namespace Tsonic.Generated;

// Native slots keep the exception itself alive across catch, transfer
// and rethrow. Only a public projection exchanges the message alone.
internal struct ErrorValue : StoredValue<ErrorValue>
{
    private Root<Fault> root;

    internal readonly Fault Exception => root.Value;
    internal static ErrorValue Hold(Fault error) => new() { root = new Root<Fault>(error) };
    internal static ErrorValue Create(Text owned) => Hold(new Fault(owned));
    internal static Text Read(ErrorValue value) => value.Exception.Read();
    internal static ErrorValue Import(Exception error) => Hold(Text.Snapshot(error));
    internal static ErrorValue? Optional(Exception? error) => error == null ? null : Import(error);
    internal readonly Exception Export() => new Exception(Exception.Message);

    internal Fault Raise()
    {
        var result = Exception;
        End();
        return result;
    }

    internal readonly ErrorValue Copy() => new() { root = root.Copy() };
    internal ErrorValue Take() { var old = this; this = default; return old; }
    internal void Set(ErrorValue value) { End(); this = value; }
    internal void End() => root.End();
    public static ErrorValue Duplicate(ErrorValue value) => value.Copy();
    public static void Release(ref ErrorValue value) => value.End();
}
