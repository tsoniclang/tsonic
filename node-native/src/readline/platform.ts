import { Editor } from "common:readline/editor";
import { setImmediate } from "../timers";
import { dispatch, uncaught } from "../events/transport";

export { Editor } from "common:readline/editor";

export type EditorOptions = {
    prompt: string | null,
    terminal: boolean | null,
    historySize: uint32 | null,
    removeHistoryDuplicates: boolean | null,
    crlfDelay: uint32 | null,
    tabSize: uint32 | null
};

export function createEditor(options: EditorOptions): Editor {
    const delay = options.crlfDelay ?? 100;
    const editor = new Editor(options.prompt ?? "> ", options.terminal ?? false, delay, options.tabSize ?? 8);
    editor.history(options.historySize ?? 30, options.removeHistoryDuplicates ?? false);
    return move(editor);
}

export function invokeLater(callback: owned<(answer: string) => void>, answer: string): void {
    const data = copy(answer);
    setImmediate(move((): void => {
        try { callback(data); }
        catch (error) { uncaught(move(error)); }
    }));
}

export function observeTask(task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void {
    dispatch(move(task), move(onFailure));
}

export function reportUncaught(message: string): void {
    uncaught(new Error(message));
}
