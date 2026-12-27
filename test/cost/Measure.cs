using System;
using System.Diagnostics;
using System.Globalization;

namespace Cost;

internal static partial class Measure
{
    private static class Result<T> { internal static T Value = default!; }

    private static long Time<T>(Func<T> function, int count, T expected) where T : IEquatable<T>
    {
        var start = Stopwatch.GetTimestamp();
        for (int i = 0; i < count; ++i) Result<T>.Value = function();
        var elapsed = Stopwatch.GetTimestamp() - start;
        if (!expected.Equals(Result<T>.Value)) throw new Exception("Result changed during measurement");
        return elapsed;
    }

    private static int failures;

    internal static void Pair<T>(string name, Func<T> generated, Func<T> hand, double limit = 1.10, string reason = "")
        where T : IEquatable<T>
    {
        if (!(limit >= 1 && limit <= 1.5) || (limit > 1.10 && string.IsNullOrWhiteSpace(reason)))
            throw new ArgumentException(name + " has an invalid budget");
        T expected = hand();
        if (!expected.Equals(generated())) throw new Exception(name + " disagrees with handwritten C#");
        int count = 1;
        while (Time(hand, count, expected) < Stopwatch.Frequency / 50 && count < (1 << 26)) count *= 2;
        Time(generated, count, expected);
        long bestGenerated = long.MaxValue, bestHand = long.MaxValue;
        for (int i = 0; i < 15; ++i)
        {
            long a, b;
            if (i % 2 == 0) { a = Time(hand, count, expected); b = Time(generated, count, expected); }
            else { b = Time(generated, count, expected); a = Time(hand, count, expected); }
            if (a <= 0 || b <= 0) throw new Exception("Invalid timing sample");
            bestHand = Math.Min(bestHand, a);
            bestGenerated = Math.Min(bestGenerated, b);
            Console.WriteLine($"{name} {count} {a} {b}");
        }
        double ratio = (double)bestGenerated / bestHand;
        Console.WriteLine(string.Create(CultureInfo.InvariantCulture, $"{name} best {ratio:F4} limit {limit:F2} {reason}"));
        if (ratio > limit) ++failures;
    }
}
