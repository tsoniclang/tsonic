export declare class ListenerGroup {
    private constructor();
    end(): void;
}
export declare function observeTask(task: Promise<void>, onFailure: (error: Error) => void): void;
