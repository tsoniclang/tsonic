import { Copy } from "lang:capabilities";
import { Editor as HostEditor, HostEditorOptions } from "./platform-host.js";
export { reportUncaught } from "./platform-host.js";
export { observeTask } from "../events/transport";

export type EditorOptions = {
    prompt: string | null;
    terminal: boolean | null;
    historySize: uint32 | null;
    removeHistoryDuplicates: boolean | null;
    crlfDelay: uint32 | null;
    tabSize: uint32 | null;
};

export class Editor implements Copy {
    private readonly handle: HostEditor;

    constructor(options: EditorOptions) {
        this.handle = new HostEditor(sendEditorOptions(options));
    }

    read(data: owned<uint8[] | null>): string[] {
        if (data === null) {
            return this.handle.read();
        }
        return this.handle.read(data);
    }

    write(text: string): string[] {
        return this.handle.write(text);
    }

    output(): string {
        return this.handle.output();
    }

    closed(): boolean {
        return this.handle.closed();
    }

    prompt(preserveCursor: boolean): void {
        this.handle.prompt(preserveCursor);
    }

    getPrompt(): string {
        return this.handle.getPrompt();
    }

    setPrompt(text: string): void {
        this.handle.setPrompt(text);
    }

    close(): void {
        this.handle.close();
    }
}

export function createEditor(options: EditorOptions): Editor {
    return new Editor(options);
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendEditorOptions(item: EditorOptions): HostEditorOptions {
    return new HostEditorOptions(
        item.prompt,
        item.terminal,
        sendUint32OrNull(item.historySize),
        item.removeHistoryDuplicates,
        sendUint32OrNull(item.crlfDelay),
        sendUint32OrNull(item.tabSize),
    );
}
