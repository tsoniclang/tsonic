#nullable enable
using System;

namespace Tsonic.Generated;

internal static class Uncaught
{
    [ThreadStatic] private static Action<Fault>? handler;
    internal static void Install(Action<Fault>? action) => handler = action;

    internal static void Print(Fault error)
    {
        Console.Error.Write("Error: ");
        if (error.Chunks is { } parts)
            foreach (string part in parts) Console.Error.Write(part);
        else Console.Error.Write(error.Message);
        Console.Error.WriteLine();
    }

    internal static void Report(Fault error)
    {
        var action = handler;
        if (action == null) throw error;
        action(error);
    }
}
