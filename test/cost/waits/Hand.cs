using System.Collections.Generic;
using System.Threading.Tasks;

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
}
