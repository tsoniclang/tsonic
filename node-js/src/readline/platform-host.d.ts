export interface HostEditorOptions {
    prompt: string | null;
    terminal: boolean | null;
    historySize: number | null;
    removeHistoryDuplicates: boolean | null;
    crlfDelay: number | null;
    tabSize: number | null;
}

export declare class Editor {
    constructor(options: HostEditorOptions);
    read(data: Uint8Array | null): string[];
    write(text: string): string[];
    output(): string;
    closed(): boolean;
    prompt(preserveCursor: boolean): void;
    getPrompt(): string;
    setPrompt(text: string): void;
    close(): void;
}
export declare function invokeLater(callback: (answer: string) => void, answer: string): void;
export declare function reportUncaught(message: string): void;
