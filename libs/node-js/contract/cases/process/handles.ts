import { stdout, stderr, stdin } from "node:process";

export async function main(): Task<void> {
    const input = stdin();
    if ((await input.readText()) !== null) throw new Error("input not at EOF");
    input.close();
    const output = stdout();
    const drain = output.onDrain((): void => { throw new Error("unexpected drain"); });
    const failed = output.onError((error: Error): void => { throw new Error(error.message); });
    const resized = output.onResize((): void => { throw new Error("unexpected resize"); });
    if (failed.isClosed() || resized.isClosed() || drain.isClosed()) throw new Error("subscription");
    drain.close();
    failed.close();
    resized.close();
    if (!drain.isClosed() || !resized.isClosed() || !failed.isClosed()) throw new Error("still listening");
    const stream = output.writable();
    await stream.write("shared\n");
    await stream.end();
    await output.finished();
    if (!output.writableEnded()) throw new Error("end not shared");
    try { output.write("unexpected"); } catch (error) { stdout().write("ended\n"); }
    const second = stdout();
    const view = second.writable();
    second.close();
    if (!second.destroyed() || !second.isClosed() || !view.isClosed()) throw new Error("closed state");
    try { second.write("unexpected"); } catch (error) { stdout().write("closed\n"); }
    const warning = stderr();
    await warning.end();
    stderr().write("independent diagnostic\n");
    const data: uint8[] = [111, 107, 10];
    await stdout().write(move(data));
}
