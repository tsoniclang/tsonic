using System;

namespace Tsonic.Generated;

internal static class Uncaught
{
    internal static void Print(Exception error) => Console.Error.WriteLine("Error: {0}", error.Message);
}
