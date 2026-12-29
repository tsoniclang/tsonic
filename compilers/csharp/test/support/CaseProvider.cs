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

    internal static Task later()
    {
        var turn = new TaskCompletionSource();
        CaseFrames.registerFrame(() => { turn.SetResult(); return 1; }, static () => {}, false);
        return turn.Task;
    }
    internal struct Tx { internal int id; }
    internal static void reset(ref Tx tx) => tx.id++;
    internal static (int, string?) point(int x) => (x, null);
    internal static IEnumerator<int> started(IEnumerator<int> items)
    {
        try
        {
            if (!items.MoveNext()) throw new Exception("Expected a yield before release");
            return items;
        }
        catch { items.Dispose(); throw; }
    }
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
    internal static string join(string[] items) => string.Join("/", items);
    internal static int mode(string name) => name switch {
        "r" => 1, "w" => 2, _ => throw new Exception("unknown mode")
    };
    internal static void stop() => throw new Exception("stop");
    internal static T same<T>(T value) => value;
    internal static T first<T,U>(T value, U other) => value;
    internal static void writeUnknown(string key, object? value) => values[key] = value;
    internal static object? readUnknown(string key) => values.GetValueOrDefault(key);

    internal sealed class B(int n = 3)
    {
        internal int value() => n;
    }
    internal sealed class A
    {
        internal static int add(A left, B right) => 2 + right.value();
    }
    internal sealed class Port(long address = 0)
    {
        internal long raw(int offset) => address + offset;
    }
    internal sealed class Stats(string path) : IDisposable
    {
        internal double size() => path.Length;
        internal double time(string zone) => zone.Length;
        public void Dispose() {}
    }
    internal sealed class S(int n)
    {
        internal int get() => n;
        internal T get<T>() => (T)(object)n;
    }
    internal sealed class Cell
    {
        internal T get<T>(T input) => input;
    }
    internal sealed class It<T> : IDisposable where T : unmanaged
    {
        internal T? next() => null;
        internal string name() => "empty";
        public void Dispose() {}
    }

    internal sealed class Deque<T> : IDisposable where T : unmanaged
    {
        private readonly Stack<T> items = new();
        internal uint count() => (uint)items.Count;
        internal void push(T item) => items.Push(item);
        internal T? pop() => items.TryPop(out var item) ? item : null;
        public void Dispose() => items.Clear();
    }
    internal sealed class Conn : IDisposable
    {
        private bool active = true;
        internal void go()
        {
            if (!active) throw new Exception("closed");
            record(1);
        }
        internal void close()
        {
            if (!active) throw new Exception("closed twice");
            active = false;
            record(10);
        }
        public void Dispose() => active = false;
    }

    private static Func<int>? saved;
    internal static int apply(Func<int> call) => call();
    internal static void twice(Action call) { call(); call(); }
    internal static string[] map(string[] items, Func<string,string> callback)
    {
        try { return Array.ConvertAll(items, x => callback(x)); }
        finally { (callback.Target as IDisposable)?.Dispose(); }
    }
    internal static void each(Action[] calls)
    {
        try { foreach (Action call in calls) call(); }
        finally
        {
            for (int i = calls.Length; i != 0;)
                (calls[--i].Target as IDisposable)?.Dispose();
        }
    }
    internal static int invoke<T>(T callback) where T : Delegate => ((Func<int>)(Delegate)callback)();
    private static void consume(Action call)
    {
        try { call(); }
        finally { (call.Target as IDisposable)?.Dispose(); }
    }
    internal static Action<Action> forward() => consume;
    internal static Action<int,Action> consumer() => (n, next) => { record(n); consume(next); };
    internal static Action<T,Action> consumer<T>() => (n, next) => { record((int)(object)n!); consume(next); };
    internal static Func<Action,Action<Action>> nested() => outer => { outer(); return consume; };
    private sealed class Saved(Action action) : IDisposable
    {
        internal string Invoke() { action(); return "called"; }
        public void Dispose() => (action.Target as IDisposable)?.Dispose();
    }
    internal static Func<string> laterCall(Action action) => new Saved(action).Invoke;
    internal static void keep(Func<int> call)
    {
        var previous = saved;
        saved = call;
        (previous?.Target as IDisposable)?.Dispose();
    }
    internal static int callKept()
    {
        var call = saved ?? throw new InvalidOperationException();
        saved = null;
        try { return call(); }
        finally { (call.Target as IDisposable)?.Dispose(); }
    }
}
