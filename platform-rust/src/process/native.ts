import { stdin, stdout, stderr } from "std::io";

export function isTerminal(fd: int32): boolean {
    if (fd === 0) return stdin().is_terminal();
    if (fd === 1) return stdout().is_terminal();
    if (fd === 2) return stderr().is_terminal();
    return false;
}

export function writeDescriptor(fd: int32, text: string): void {
    const data = text.toBytes();
    if (fd === 1) {
        let channel = stdout().lock();
        channel.write_all(data);
    } else if (fd === 2) {
        let channel = stderr().lock();
        channel.write_all(data);
    } else throw new Error("Expected a standard output descriptor");
}
