const worker = `    static void Worker(Action run) {
        int sender = Environment.CurrentManagedThreadId;
        var worker = new System.Threading.Thread(() => {
            if (Environment.CurrentManagedThreadId == sender) throw new InvalidOperationException("thread");
            run();
        });
        worker.Start();
        worker.Join();
    }`;

// Statically reference every generated entry so NativeAOT sees the same
// calls as the CLR. The shared generators use only integral arguments.
export function direct(programs) {
    const methods = [],
        dispatch = [];
    for (const { id, inputs, thread } of programs) {
        const calls = [];
        if (inputs.some(input => input.executor)) {
            calls.push("        using var executor = new System.Threading.CancellationTokenSource();");
        }
        for (const { owner, name, args, executor } of inputs) {
            if (!args.every(Number.isSafeInteger)) {
                throw Error("Unexpected generated argument for " + name);
            }
            const values = executor ? ["executor", ...args] : args;
            calls.push(`        {
            var result = ${owner}.@${name}(${values.join(", ")});
            CaseFrames.Drain();
            await Put(w, result);
        }`);
        }
        methods.push(`    static async Task Run${id}(Utf8JsonWriter w) {
${calls.join("\n")}
    }`);
        const call = `Run${id}(w).GetAwaiter().GetResult()`;
        dispatch.push(`                case "C${id}": ${thread ? "Worker(() => " + call + ")" : call}; break;`);
    }
    return `using System;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;
internal static class Caller {
${programs.some(item => item.thread) ? worker : ""}
    static Task Put(Utf8JsonWriter w, int n) {
        w.WriteStartObject(); w.WriteNumber("gives", n); w.WriteEndObject();
        return Task.CompletedTask;
    }
    static Task Put(Utf8JsonWriter w, string s) {
        w.WriteStartObject(); w.WriteString("gives", s); w.WriteEndObject();
        return Task.CompletedTask;
    }
    static Task Put(Utf8JsonWriter w, int[] items) {
        w.WriteStartObject(); w.WriteStartArray("gives");
        foreach (int n in items) w.WriteNumberValue(n);
        w.WriteEndArray(); w.WriteEndObject();
        return Task.CompletedTask;
    }
    static async Task Put(Utf8JsonWriter w, Task<int> task) => await Put(w, await task);
    static async Task Put(Utf8JsonWriter w, Task<int[]> task) => await Put(w, await task);
    static async Task Put(Utf8JsonWriter w, Task<string> task) => await Put(w, await task);
${methods.join("\n")}
    static void Main(string[] folders) {
        foreach (string folder in folders) {
            using var data = new MemoryStream();
            using var w = new Utf8JsonWriter(data);
            w.WriteStartArray();
            switch (folder) {
${dispatch.join("\n")}
                default: throw new ArgumentException(folder);
            }
            w.WriteEndArray();
            w.Flush();
            File.WriteAllBytes(Path.Combine(folder, "answers.json"), data.ToArray());
        }
    }
}`;
}
