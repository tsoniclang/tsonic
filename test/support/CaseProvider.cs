using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Tsonic.Generated;

// Each case gets one provider. The observations belong to the case,
// including when a single source has several calls.
internal static class CaseProvider
{
    private static readonly List<int> log = new();
    private static readonly Dictionary<string, object?> values = new();

    internal static async Task later() => await Task.Yield();
    internal static void record(int n) => log.Add(n);
    internal static int[] notes()
    {
        var result = log.ToArray();
        log.Clear();
        return result;
    }
    internal static int drain()
    {
        int total = 0;
        foreach (int value in notes()) total += value;
        return total;
    }
    internal static void failClose()
    {
        record(1);
        throw new Exception("close");
    }

    internal static int abs(int value) => Math.Abs(value);
    internal static bool abs(bool value) => value;
    internal static int size(string path) => path.Length;
    internal static int mode(string name) => name switch {
        "r" => 1, "w" => 2, _ => throw new Exception("unknown mode")
    };
    internal static void stop() => throw new Exception("stop");
    internal static T same<T>(T value) => value;
    internal static T first<T,U>(T value, U other) => value;
    internal static void writeUnknown(string key, object? value) => values[key] = value;
    internal static object? readUnknown(string key) => values.GetValueOrDefault(key);
}
