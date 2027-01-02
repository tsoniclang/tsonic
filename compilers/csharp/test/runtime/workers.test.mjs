import { run, tasks } from "./probe.mjs";
import test from "node:test";

test("dedicated and queued jobs settle one outcome on every ownership path", () => {
    run(
        [...tasks, "sharing/Entry.cs", "async/Imports.cs"],
        `using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

static class Probe {
    static readonly CountdownEvent published = new(3);
    static void Report(Fault failure)
    {
        if (failure.Message != "release") { throw new Exception("unexpected failure", failure); }
        published.Signal();
    }

    static int retired;
    static Action check = () => {};
    struct Mark(int value) : IStored<Mark>
    {
        private int value = value;
        public static implicit operator Mark(int value) => new(value);
        public static implicit operator int(Mark item) => item.value;
        public Mark Copy(in Mark item) => throw new InvalidOperationException();
        public void Release(ref Mark item, object? caller) {
            if (item.value != 42) throw new Exception("wrong result");
            check();
            Interlocked.Increment(ref retired);
            throw new Fault("release");
        }
    }

    static void Refused() {
        int calls = 0, ends = 0;
        var original = new Fault("refused");
        try {
            Entry<Mark>.Start<int>(() => ++calls, () => { ends++; throw new Fault("cleanup"); },
                (_, _) => throw original);
            throw new Exception("accepted");
        } catch (Fault error) when (error == original) {}
        if (calls != 0 || ends != 1) throw new Exception("refusal");
        var pending = Entry<Mark>.Start(() => ++calls, () => ends++, (run, cancel) => {
            cancel();
            return run;
        });
        try { pending(); throw new Exception("ran"); } catch (OperationCanceledException) {}
        if (calls != 0 || ends != 2) throw new Exception("cancel");
    }

    static void Failed() {
        int status = Environment.ExitCode;
        var original = new Fault("worker");
        int ends = 0;
        var handle = Dedicated<Mark>.Start(() => throw original, () => { ends++; throw new Fault("cleanup"); }, Report);
        try { handle.Join(); throw new Exception("success"); }
        catch (Fault error) when (error == original) {}
        handle.Dispose();
        if (retired != 0 || ends != 1) throw new Exception("worker failure");
        var lost = Dedicated<Mark>.Start(() => 42, () => throw original, Report);
        try { lost.Join(); throw new Exception("success"); }
        catch (Fault error) when (error == original) {}
        if (retired != 1) throw new Exception("abandoned result");
        if (Environment.ExitCode != status) throw new Exception("worker failure reached the process");
    }

    static void Detached(bool early) {
        using var running = new ManualResetEventSlim();
        using var proceed = new ManualResetEventSlim();
        var baseline = retired;
        Thread worker = null;
        var handle = Dedicated<Mark>.Start(() => {
            worker = Thread.CurrentThread;
            running.Set();
            if (!proceed.Wait(5000)) throw new Exception("blocked release");
            return 42;
        }, () => {}, Report);
        if (!running.Wait(5000)) throw new Exception("start");
        bool outside = false;
        check = () => outside = Task.Run(handle.Dispose).Wait(5000);
        if (early) handle.Dispose();
        proceed.Set();
        if (!worker.Join(8000)) throw new Exception("worker");
        handle.Dispose();
        if (!outside || retired != baseline + 1) throw new Exception("detached");
        check = () => {};
    }

    static void Pooled() {
        using var running = new ManualResetEventSlim();
        using var proceed = new ManualResetEventSlim();
        var baseline = retired;
        int ends = 0;
        {
            var job = Entry<Mark>.Start<Job<Mark>>(() => {
                running.Set();
                if (!proceed.Wait(5000)) throw new Exception("waited for worker");
                return 42;
            }, () => ends++, (run, cancel) => Job<Mark>.Queue(run, cancel, Report));
            if (!running.Wait(5000)) throw new Exception("pool");
            job.End();
        }
        proceed.Set();
        if (!SpinWait.SpinUntil(() => Volatile.Read(ref retired) == baseline + 1, 5000) || ends != 1)
            throw new Exception("late result");
    }

    static void Main() {
        Refused();
        Failed();
        Detached(true);
        Detached(false);
        Pooled();
        if (!published.Wait(5000)) { throw new Exception("result release"); }
    }
}`,
    );
});

test("bounded arguments share a single claim", () => {
    run(
        ["collections/Items.cs", "sharing/Bounded.cs", "Fault.cs"],
        `#nullable enable
using System;
using System.Threading;
namespace Tsonic.Runtime;
static class Probe {
    sealed class Token : global::Tsonic.Native.Owner { public void Dispose() {} }

    static void Main() {
        int calls = 0;
        Action<Token>? invoke = _ => ++calls;
        var body = new global::Tsonic.Native.ScopeBody<Token>(ref invoke);
        var copy = body;
        using var token = new Token();
        body.Invoke(token);
        try { copy.Invoke(token); throw new Exception("body twice"); }
        catch (InvalidOperationException) { }
        Func<Action>? submit = () => () => ++calls;
        var job = new global::Tsonic.Native.BoundedJob(ref submit);
        var duplicate = job;
        job.Start()();
        try { duplicate.Start(); throw new Exception("start twice"); }
        catch (InvalidOperationException) { }
        if (calls != 2) throw new Exception("claim");
    }
}`,
    );
});
