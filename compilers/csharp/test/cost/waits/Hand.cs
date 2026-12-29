using System.Collections.Generic;
using System.Threading.Tasks;
using Tsonic.Runtime;

namespace Cost;

internal static partial class Hand
{
    private static IEnumerable<int> Numbers(int count)
    {
        for (int i = 0; i < count; ++i) if (i % 3 != 0) yield return i;
    }

    internal static long Items(int count)
    {
        long sum = 0;
        foreach (int value in Numbers(count)) sum += value;
        return sum;
    }

    private static Task<int> First(int value) => Task.FromResult(value % 7);
    private static async Task<int> Second(int value) => await First(value) + 1;
    private static async Task<int> Third(int value) => await Second(value) + 1;
    private static async Task<int> Fourth(int value) => await Third(value) + 1;
    private static async Task<int> Fifth(int value) => await Fourth(value) + 1;

    internal static async Task<int> Nested(int count)
    {
        int sum = 0;
        for (int i = 0; i < count; ++i) sum = sum % 1000 + await Fifth(i);
        return sum;
    }

    private static async IAsyncEnumerable<int> Immediate(int count)
    {
        for (int i = 0; i < count; ++i) if (i % 3 != 0) yield return i;
    }

    internal static async Task<long> AsyncReady(int count)
    {
        long sum = 0;
        await foreach (int item in Immediate(count)) sum += item;
        return sum;
    }

    private static async IAsyncEnumerable<int> Periodic(int count)
    {
        for (int i = 0; i < count; ++i)
        {
            if ((i & 1023) == 0) await clock.tick();
            if (i % 3 != 0) yield return i;
        }
    }

    internal static async Task<long> AsyncWaiting(int count)
    {
        long sum = 0;
        await foreach (int item in Periodic(count)) sum += item;
        return sum;
    }

    internal static async Task<long> BodyWaiting(int count)
    {
        long sum = 0;
        foreach (int item in Numbers(count))
        {
            if ((item & 1023) == 0) await clock.tick();
            sum += item;
        }
        return sum;
    }

    private static IEnumerable<int> Through(int count)
    {
        foreach (int item in Numbers(count)) yield return item;
    }

    internal static long Delegated(int count)
    {
        long sum = 0;
        foreach (int item in Through(count)) sum += item;
        return sum;
    }

    private static IEnumerable<int> Branch(int lo, int hi)
    {
        if (hi - lo <= 64)
        {
            for (int i = lo; i < hi; ++i) if (i % 3 != 0) yield return i;
        }
        else
        {
            int mid = lo + ((hi - lo) >> 1);
            foreach (int item in Branch(lo, mid)) yield return item;
            foreach (int item in Branch(mid, hi)) yield return item;
        }
    }

    internal static long Tree(int count)
    {
        long sum = 0;
        foreach (int item in Branch(0, count)) sum += item;
        return sum;
    }

    private static long Consume(IEnumerable<int> items)
    {
        long sum = 0;
        foreach (int item in items) sum += item;
        return sum;
    }

    internal static long Passed(int count) => Consume(Numbers(count));

    private readonly record struct Holder(IEnumerable<int> Items);

    internal static long Stored(int count)
    {
        Holder holder = new(Numbers(count));
        long sum = 0;
        foreach (int item in holder.Items) sum += item;
        return sum;
    }

    internal static long Repeated(int count)
    {
        long sum = 0;
        foreach (int item in Numbers(count))
        {
            if (item > (count >> 1)) break;
            sum += item;
        }
        foreach (int item in Numbers(count)) sum += item;
        return sum;
    }
}

internal static partial class Measure
{
    private static long Checked(long sum, int turns, long expected)
    {
        int completed = clock.Turns;
        clock.Turns = 0;
        if (completed != turns || sum != expected)
            throw new System.Exception($"Expected {expected} after {turns} turns, got {sum} after {completed}");
        return sum;
    }

    private static long Complete(Task<long> task) => task.GetAwaiter().GetResult();

    private static Binding Waker(System.Threading.AutoResetEvent signal)
    {
        System.Action notify = () => { signal.Set(); };
        return Binding.Import(notify);
    }

    private static long Complete(Job<long, PlainItems<long>> job)
    {
        using var signal = new System.Threading.AutoResetEvent(false);
        Root active = null!;
        static void Invoke(Binding value) => value.Function<System.Action>()();
        void Admit(Root root, bool independent)
        {
            active = root;
            System.Action stop = root.End;
            root.Install(Binding.Import(stop), Invoke, Waker(signal), Invoke);
        }

        var result = job.Publish(Admit, static value => value);
        try
        {
            while (true)
            {
                bool? ready = active.Poll();
                if (ready == true) { return result.GetAwaiter().GetResult(); }
                if (ready == null && !signal.WaitOne(10000)) { throw new System.TimeoutException(); }
            }
        }
        finally { active.End(); }
    }
}
