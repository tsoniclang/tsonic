interface Finish<T> { finish(this: owned<this>): T; }class Bad implements Finish<Bad> {
        finish(this: Bad): Bad { return new Bad(); }
    }export function main(): void {}