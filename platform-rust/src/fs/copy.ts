import { File, OpenOptions } from "std::fs";
import { copy as transfer } from "std::io";
import { identical } from "./metadata";

export function contents(source: string, target: string): void {
    let input = File.open(source);
    const info = input.metadata();
    if (info.is_dir()) throw new Error("Cannot copy a directory as a file");
    let options = new OpenOptions();
    options.write(true);
    options.create(true);
    let output = options.open(target);
    if (identical(info, output.metadata())) throw new Error("Cannot copy a file onto itself");
    output.set_len(0);
    transfer(input, output);
}
