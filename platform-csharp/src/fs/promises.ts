import { File } from "System.IO";
import { decode } from "./content";

export async function readBytesTask(path: string): Task<uint8[]> {
    const bytes = await File.ReadAllBytesAsync(path);
    return bytes.toList();
}

export async function readTextTask(path: string, encoding: string): Task<string> {
    const bytes = await File.ReadAllBytesAsync(path);
    return decode(bytes, encoding);
}

export async function writeTextTask(path: string, data: string, append: boolean): Task<void> {
    if (append) await File.AppendAllTextAsync(path, data);
    else await File.WriteAllTextAsync(path, data);
}

export async function writeBytesTask(path: string, data: owned<uint8[]>, append: boolean): Task<void> {
    if (append) await File.AppendAllBytesAsync(path, move(data));
    else await File.WriteAllBytesAsync(path, move(data));
}
