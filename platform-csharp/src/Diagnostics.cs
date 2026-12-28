using System;
using System.Diagnostics.CodeAnalysis;

namespace Tsonic.Platform;

public static class Diagnostics
{
    public static string stack() => Environment.StackTrace;
    public static string message(Exception error) => error.Message;
    [DoesNotReturn]
    public static void damaged(string message) => Environment.FailFast(message);
}
