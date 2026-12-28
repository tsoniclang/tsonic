import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { now } from "platform:clock";
import { Line } from "./line";

export class Editor implements Copyable {
    private readonly line: Shared<Mutex<Line>>;

    constructor(prompt: string, terminal: boolean, delay: uint32, tab: uint32) {
        this.line = new Shared<Mutex<Line>>(new Mutex<Line>(new Line(prompt, terminal, delay, tab)));
    }

    history(size: uint32, unique: boolean): void {
        using guard = this.line.value.lock();
        guard.value.history(size, unique);
    }

    read(data: owned<uint8[] | null>): string[] {
        const time = now(false);
        using guard = this.line.value.lock();
        return guard.value.read(move(data), time);
    }

    write(text: string): string[] {
        const time = now(false);
        using guard = this.line.value.lock();
        return guard.value.consume(text, false, time);
    }

    prompt(preserve: boolean): void {
        using guard = this.line.value.lock();
        guard.value.show(preserve);
    }

    output(): string {
        using guard = this.line.value.lock();
        return guard.value.output();
    }

    closed(): boolean {
        using guard = this.line.value.lock();
        return guard.value.ended;
    }

    getPrompt(): string {
        using guard = this.line.value.lock();
        return guard.value.prompt;
    }

    setPrompt(text: string): void {
        using guard = this.line.value.lock();
        guard.value.prompt = text;
    }

    close(): void {
        using guard = this.line.value.lock();
        guard.value.ended = true;
    }
}
