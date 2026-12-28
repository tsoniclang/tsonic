import { Console } from "System";

export function isTerminal(fd: int32): boolean {
    if (fd === 0) return !Console.IsInputRedirected();
    if (fd === 1) return !Console.IsOutputRedirected();
    if (fd === 2) return !Console.IsErrorRedirected();
    return false;
}

export function writeDescriptor(fd: int32, text: string): void {
    if (fd !== 1 && fd !== 2) throw new Error("Expected standard output or standard error");
    const bytes = text.toBytes();
    const output = fd === 1 ? Console.OpenStandardOutput() : Console.OpenStandardError();
    try {
        output.Write(bytes);
        output.Flush();
    } finally {
        output.Dispose();
    }
}
