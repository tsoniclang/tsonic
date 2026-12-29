import { Rc } from "common:rc";
import type { ReadableSource, WritableSink } from "../stream/contracts";
import { createEditor, EditorOptions } from "./platform";
import { Reader, Writer } from "./engine";
import { InterfaceHandle } from "./core";

export { InterfaceHandle } from "./core";

export class ReadLineOptions {
    input: ReadableSource;
    output: WritableSink | null;
    prompt: string | null;
    terminal: boolean | null;
    historySize: uint32 | null;
    removeHistoryDuplicates: boolean | null;
    crlfDelay: uint32 | null;
    tabSize: uint32 | null;

    constructor(input: owned<ReadableSource>) {
        this.input = move(input);
        this.output = null;
        this.prompt = null;
        this.terminal = null;
        this.historySize = null;
        this.removeHistoryDuplicates = null;
        this.crlfDelay = null;
        this.tabSize = null;
    }
}

export function createReadlineHandle(options: owned<ReadLineOptions>): InterfaceHandle {
    const { input, output, prompt, terminal, historySize, removeHistoryDuplicates, crlfDelay, tabSize } = move(options);
    if (tabSize !== null && tabSize === 0) {
        throw new Error("ERR_OUT_OF_RANGE: options.tabSize must be at least 1");
    }
    const settings: EditorOptions = { prompt, terminal, historySize, removeHistoryDuplicates, crlfDelay, tabSize };
    const editor = createEditor(settings);
    let sink: Rc<Writer> | null = null;
    if (output !== null) {
        sink = new Rc<Writer>(new Writer(move(output)));
    }
    return new InterfaceHandle(new Reader(move(input), move(sink), editor));
}
