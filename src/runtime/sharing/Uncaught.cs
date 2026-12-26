#nullable enable
using System;

namespace Tsonic.Generated;

internal static class Uncaught
{
    internal static void Print(Fault error)
    {
        Console.Error.Write("Error: ");
        if (error.Chunks is { } parts)
            foreach (string part in parts) Console.Error.Write(part);
        else Console.Error.Write(error.Message);
        Console.Error.WriteLine();
    }
}
