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
        double[] ratios = new double[11];
        for (int i = 0; i < ratios.Length; ++i)
        {
            long a, b;
            if (i % 2 == 0) { a = Time(hand, count, expected); b = Time(generated, count, expected); }
            else { b = Time(generated, count, expected); a = Time(hand, count, expected); }
            if (a <= 0 || b <= 0) throw new Exception("Invalid timing sample");
            ratios[i] = (double)b / a;
            Console.WriteLine($"{name} {count} {a} {b}");
        }
        Array.Sort(ratios);
        double ratio = ratios[ratios.Length / 2];
        Console.WriteLine(string.Create(CultureInfo.InvariantCulture, $"{name} median {ratio:F4} limit {limit:F2} {reason}"));
        if (ratio > limit) ++failures;
    }
}
