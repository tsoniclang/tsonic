export declare class KeyIndex<K> {
    constructor();
    len(): number;
    find(key: K): number | null;
    set(key: K, slot: number): void;
    remove(key: K): void;
    clear(): void;
}
