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

    private static (double, string) Budget(string name) => name switch
    {
        "chains" => (1.20, "The x64 JIT moves the signed half into the common branch result slot."),
        "sorted" => (1.30, "Sift checks the current mutable list size and both exchange places. Hand uses one fixed span."),
        "texts" => (1.25, "Each label owns native text storage released after comparison."),
        "words" => (1.40, "End each text claim in reverse before freeing the list. Hand leaves both to the collector."),
        "removals" => (1.50, "Preserve order, mix keys with the process seed and keep gaps until compaction."),
        "optional" => (1.20, "Test an arm tag and move its payload into the join slot. Hand tests the CLR nullable bit."),
        "caught" => (1.50, "The fault owns its message through each catch read and release."),
        "floatText" => (1.50, "Check the shortest digits for exponent conversion and return an owned text."),
        "items" => (1.40, "Restore the cursor only after Current succeeds and consume it on failure."),
        "stored" => (1.20, "Resolve the stored cursor's reader on each request and consume it on failure."),
        "passed" or "repeated" => (1.25, "Resolve the movable cursor per request and restore it only after Current, including for early break."),
        "asyncWaiting" => (1.60, "Transfer the cursor to each pending move and close through the producer's actual wait."),
        "bodyWaiting" => (1.60, "Restore the movable cursor after delivery and keep it separate from the body's outstanding wait."),
        "labelledBreak" => (3.00, "Each row takes a strong claim and releases it on either exit. Hand uses a CLR reference. Jeswin accepted 2.8x on 31 December 2026. Keep countedBreak at 1.10."),
        "cuts" => (3.00, "Two positions retain and release the source and the slice validates both positions. Hand uses integer offsets."),
        _ => (1.10, "")
    };

    internal static void Pair<T>(string name, Func<T> generated, Func<T> hand)
        where T : IEquatable<T>
    {
        var (limit, reason) = Budget(name);
        double ceiling = name switch
        {
            "cuts" or "labelledBreak" => 3.00,
            "asyncWaiting" or "bodyWaiting" => 1.60,
            _ => 1.50
        };
        if (!(limit >= 1 && limit <= ceiling) || (limit > 1.10 && string.IsNullOrWhiteSpace(reason)))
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
