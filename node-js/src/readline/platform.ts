export { observeTask } from "../events/transport";

export type EditorOptions = {
    prompt: string | null,
    terminal: boolean | null,
    historySize: uint32 | null,
    removeHistoryDuplicates: boolean | null,
    crlfDelay: uint32 | null,
    tabSize: uint32 | null
};

export declare class Editor implements ImplicitlyCopyable {
    constructor(options: EditorOptions);
    read(data: owned<uint8[] | null>): string[];
    write(text: string): string[];
    output(): string;
    closed(): boolean;
    prompt(preserveCursor: boolean): void;
    getPrompt(): string;
    setPrompt(text: string): void;
    close(): void;
}

export function createEditor(options: EditorOptions): Editor {
    return new Editor(options);
}

export declare function invokeLater(
    callback: owned<(answer: string) => void>,
    answer: string
): void;

export declare function reportUncaught(message: string): void;
