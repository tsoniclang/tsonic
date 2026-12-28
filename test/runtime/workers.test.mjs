import { run, tasks } from "./probe.mjs";
import test from "node:test";

test("dedicated and queued jobs settle one outcome on every ownership path", () => {
    run([...tasks, "sharing/Entry.cs", "async/Imports.cs"], `using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
namespace Tsonic.Runtime;

static class Probe {
    sealed class Reports : StringWriter {
        internal readonly CountdownEvent published = new(3);
        public override void WriteLine(string format, object arg0) {
            base.WriteLine(format, arg0);
            published.Signal();
        }
    }

    static int retired;
    static Action check = () => {};
    readonly struct Mark : ReleaseItem<int> {
        public static void End(ref int value) {
            if (value != 42) throw new Exception("wrong result");
            check();
            Interlocked.Increment(ref retired);
            throw new Fault("release");
        }
    }

    static void Refused() {
        int calls = 0, ends = 0;
        var original = new Fault("refused");
        try {
            Entry<int,Mark>.Start<int>(() => ++calls, () => { ends++; throw new Fault("cleanup"); },
                (_, _) => throw original);
            throw new Exception("accepted");
        } catch (Fault error) when (error == original) {}
        if (calls != 0 || ends != 1) throw new Exception("refusal");
        var pending = Entry<int,Mark>.Start(() => ++calls, () => ends++, (run, cancel) => {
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
        var handle = Dedicated<int,Mark>.Start(() => throw original, () => { ends++; throw new Fault("cleanup"); });
        try { handle.Join(); throw new Exception("success"); }
        catch (Fault error) when (error == original) {}
        handle.Dispose();
        if (retired != 0 || ends != 1) throw new Exception("worker failure");
        var lost = Dedicated<int,Mark>.Start(() => 42, () => throw original);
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
        var handle = Dedicated<int,Mark>.Start(() => {
            worker = Thread.CurrentThread;
            running.Set();
            if (!proceed.Wait(5000)) throw new Exception("blocked release");
            return 42;
        }, () => {});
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
        Loop.Run(() => {
            var job = Entry<int,Mark>.Start<Job<int,Mark>>(() => {
                running.Set();
                if (!proceed.Wait(5000)) throw new Exception("waited for worker");
                return 42;
            }, () => ends++, Job<int,Mark>.Queue);
            if (!running.Wait(5000)) throw new Exception("pool");
            job.End();
        });
        proceed.Set();
        if (!SpinWait.SpinUntil(() => Volatile.Read(ref retired) == baseline + 1, 5000) || ends != 1)
            throw new Exception("late result");
    }

    static void Main() {
        Refused();
        Failed();
        var original = Console.Error;
        var messages = new Reports();
        Console.SetError(messages);
        try {
            Detached(true);
            Detached(false);
            Pooled();
            if (!messages.published.Wait(5000) || messages.ToString().Split("Error: release").Length != 4)
                throw new Exception("result release");
        } finally { Console.SetError(original); }
    }
}`);
});

test("bounded arguments share a single claim and waits preserve guard ownership", () => {
    run(["collections/Items.cs", "sharing/Count.cs", "sharing/Mutex.cs", "sharing/Bounded.cs", "Fault.cs"], `#nullable enable
using System;
using System.Threading;
namespace Tsonic.Runtime;
static class Messages { internal const string Reentry = "again"; }
static class Probe {
    sealed class Token : global::Tsonic.Native.Owner { public override void Dispose() {} }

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

        var mutex = Mutex<int>.Create(0, true);
        var other = Mutex<int>.Create(1, true);
        var set = mutex.Borrow().Condition();
        var bad = other.Lock(7);
        try { bad.Borrow().Wait(set); throw new Exception("wrong mutex"); }
        catch (Fault) { }
        try { other.Lock(7); throw new Exception("unlocked early"); }
        catch (Fault) { }
        bad.End();

        var g = mutex.Lock(7);
        var worker = new Thread(() => {
            var w = mutex.Lock(7);
            try { w.Data = 4; set.Signal(); }
            finally { w.End(); }
        });
        worker.Start();
        while (g.Data != 4) g.Borrow().Wait(set);
        try { mutex.Lock(7); throw new Exception("lost guard"); }
        catch (Fault) { }
        g.End();
        worker.Join();
    }
}`);
});
