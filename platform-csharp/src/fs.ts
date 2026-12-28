import { Directory, File } from "System.IO";

export function rename(source: string, target: string): void {
    if (Directory.Exists(source)) {
        Directory.Move(source, target);
        return;
    }
    if (File.Exists(target)) {
        File.Replace(source, target, null);
        return;
    }
    File.Move(source, target);
}

export function writeText(path: string, data: string, append: boolean): void {
    if (append) File.AppendAllText(path, data);
    else File.WriteAllText(path, data);
}
