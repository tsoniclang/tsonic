#nullable enable
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

internal static class Caller
{
    private static object? Argument(JsonElement value, Type target)
    {
        if (value.ValueKind == JsonValueKind.Null) { return null; }
        if (target.IsByRef) { target = target.GetElementType()!; }
        target = Nullable.GetUnderlyingType(target) ?? target;
        if (target == typeof(object))
        {
            return value.ValueKind switch
            {
                JsonValueKind.String => value.GetString(),
                JsonValueKind.Number when value.TryGetInt32(out int n) => n,
                JsonValueKind.Number => value.GetDouble(),
                JsonValueKind.True or JsonValueKind.False => value.GetBoolean(),
                _ => value.Clone(),
            };
        }
        if (target.IsArray)
        {
            var type = target.GetElementType()!;
            Array items = Array.CreateInstance(type, value.GetArrayLength());
            int index = 0;
            foreach (var item in value.EnumerateArray()) { items.SetValue(Argument(item, type), index++); }
            return items;
        }
        if (value.ValueKind == JsonValueKind.Object)
        {
            if (value.TryGetProperty("integer", out var integer))
            {
                return Convert.ChangeType(integer.GetString(), target, CultureInfo.InvariantCulture);
            }
            double special = double.Parse(value.GetProperty("float").GetString()!, CultureInfo.InvariantCulture);
            if (target == typeof(Half)) { return (Half)special; }
            return Convert.ChangeType(special, target, CultureInfo.InvariantCulture);
        }
        return JsonSerializer.Deserialize(value, target);
    }

    private static object? Answer(object? value)
    {
        if (value is long or ulong) { return new { integer = Convert.ToString(value, CultureInfo.InvariantCulture) }; }
        if (value is Array items)
        {
            var values = new List<object?>();
            foreach (var item in items) { values.Add(Answer(item)); }
            return values;
        }
        if (value is Half half) { value = (double)half; }
        if (value is float single) { value = (double)single; }
        if (value is double number)
        {
            if (!double.IsFinite(number)) { return new { @float = number.ToString(CultureInfo.InvariantCulture) }; }
            if (number == 0 && double.IsNegative(number)) { return new { @float = "-0" }; }
        }
        return value;
    }

    private static async Task<object> Call(JsonElement call, CancellationTokenSource? executor)
    {
        var owner = typeof(Caller).Assembly.GetType(call.GetProperty("owner").GetString()!, true)!;
        var method = owner.GetMethod(call.GetProperty("name").GetString()!, BindingFlags.Public | BindingFlags.Static)!;
        var parameters = method.GetParameters();
        var inputs = call.GetProperty("args");
        int offset = executor == null ? 0 : 1;
        if (inputs.GetArrayLength() + offset != parameters.Length) { throw new InvalidDataException("Argument count"); }
        var args = new object?[parameters.Length];
        if (executor != null) { args[0] = executor; }
        for (int i = offset; i < args.Length; i++) { args[i] = Argument(inputs[i - offset], parameters[i].ParameterType); }
        var result = method.ReturnType;
        object? value;
        try { value = method.Invoke(null, args); }
        catch (TargetInvocationException e) when (e.InnerException is Exception failure)
        {
            return new { throws = failure.Message };
        }
        finally { CaseFrames.Drain(); }
        if (value is Task task)
        {
            try { await task; }
            catch (Exception failure) { return new { throws = failure.Message }; }
            if (result == typeof(Task)) { return new {}; }
            value = result.GetProperty("Result")!.GetValue(task);
        }
        if (result == typeof(void)) { return new {}; }
        return new { gives = Answer(value) };
    }

    public static void Main(string[] folders)
    {
        if (folders.Length == 0) { RunCase("."); }
        foreach (string folder in folders) { RunCase(folder); }
    }

    private static void RunCase(string folder)
    {
        using var document = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(folder,"calls.json")));
        var answers = new List<object>();
        CancellationTokenSource? executor = null;
        try
        {
            foreach (var call in document.RootElement.GetProperty("inputs").EnumerateArray())
            {
                var caller = call.GetProperty("executor").GetBoolean() ? (executor ??= new()) : null;
                answers.Add(Call(call, caller).GetAwaiter().GetResult());
            }
        }
        finally { executor?.Dispose(); }
        File.WriteAllBytes(Path.Combine(folder,"answers.json"), JsonSerializer.SerializeToUtf8Bytes(answers));
    }
}
