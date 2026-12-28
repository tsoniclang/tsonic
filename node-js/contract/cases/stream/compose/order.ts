import { compose, PassThrough, StreamStage } from "node:stream";
import { stdout } from "node:process";

class Stage implements StreamStage {
    private readonly label: string;
    private readonly pass: PassThrough;

    constructor(label: string) {
        this.label = label;
        this.pass = new PassThrough();
    }

    read(): Task<uint8[] | null> { return this.pass.read(); }
    write(data: owned<uint8[]>): Task<void> { return this.pass.write(move(data)); }
    end(): Task<void> { return this.pass.end(); }
    close(): void {
        stdout().write(this.label);
        this.pass.close();
        if (this.label === "b") throw new Error("close failed");
    }
}

export async function main(): Task<void> {
    const stream = compose(new Stage("a"), new Stage("b"), new Stage("c"));
    const other = stream.clone();
    const wait = stream.read();
    try { other.close(); }
    catch (error) { stdout().write(" " + error.message + "\n"); }
    stream.close();
    try { const value = await move(wait); }
    catch { stdout().write("settled\n"); }
}
