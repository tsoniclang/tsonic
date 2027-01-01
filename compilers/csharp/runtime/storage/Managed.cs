#nullable enable
using System;

namespace Tsonic.Runtime;

internal static class Managed
{
    internal static object Required(object? value) =>
        value ?? throw new InvalidOperationException("Required CLR reference was null");
}
