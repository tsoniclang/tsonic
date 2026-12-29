#nullable enable
using System;

namespace Tsonic.Runtime;

// Source handlers catch Fault only. A close can carry a failing cleanup.
internal sealed class Closed : Exception
{
    internal Fault? Failure;
    internal Closed(Fault? failure = null) => Failure = failure;
}
