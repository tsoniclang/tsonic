#nullable enable
using System;

namespace Tsonic.Generated;

// Each generated static field denotes one closed program type. Unlike an
// executor slot, its strong reference stays live when the last loop ends.
internal sealed class ProcessSlot<T, Policy> where T : struct where Policy : struct, Items<T>
{
    private readonly object gate = new();
    private bool creating, published;
    private T owner;

    internal T Get(Func<T> create)
    {
        lock (gate)
        {
            // Only the thread inside its own factory can re-enter this monitor.
            if (creating) throw new Fault("Recursive process slot creation");
            if (!published)
            {
                creating = true;
                try
                {
                    owner = create();
                    published = true;
                }
                finally { creating = false; }
            }
            return Policy.Copy(owner);
        }
    }
}
