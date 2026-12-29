using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

record Item(uint id, string name);

[JsonSerializable(typeof(Item))]
[JsonSerializable(typeof(Item[]))]
partial class ItemContext : JsonSerializerContext { }

static class JsonHand
{
    static uint Check(Item? item) => item is { id: 1234, name: "sapphires" }
        ? item.id : throw new InvalidDataException();

    internal static (long, long) Bench(string name)
    {
        var context = ItemContext.Default;
        string document = File.ReadAllText("list.json");
        const string text = """{"id":1234,"name":"sapphires"}""";
        var item = JsonSerializer.Deserialize(text, context.Item)!;
        var list = JsonSerializer.Deserialize(document, context.ItemArray)!;
        long total = 0;
        long start = Stopwatch.GetTimestamp();
        if (name == "parseClass")
            for (int i = 0; i < 20000; ++i) total += Check(JsonSerializer.Deserialize(text, context.Item));
        else if (name == "parseList")
            for (int i = 0; i < 256; ++i)
            {
                var values = JsonSerializer.Deserialize(document, context.ItemArray)!;
                if (values.Length != 128) throw new InvalidDataException();
                foreach (var value in values) total += Check(value);
            }
        else if (name is "writeClass" or "writeList")
        {
            bool single = name == "writeClass";
            for (int i = 0; i < (single ? 20000 : 256); ++i)
            {
                string value = single ? JsonSerializer.Serialize(item, context.Item)
                    : JsonSerializer.Serialize(list, context.ItemArray);
                if (value != (single ? text : document)) throw new InvalidDataException();
                total += Encoding.UTF8.GetByteCount(value);
            }
        }
        else throw new ArgumentException(name);
        return ((long)Stopwatch.GetElapsedTime(start).TotalNanoseconds, total);
    }
}
