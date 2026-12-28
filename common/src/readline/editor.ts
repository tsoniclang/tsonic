import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { Clone } from "lang:capabilities";

import { now } from "platform:clock";
import { Line } from "./line";

export class Editor implements Clone {
    private readonly line: Rc<Mutex<Line>>;

    constructor(prompt: string, terminal: boolean, delay: uint32, tab: uint32) {
        this.line = new Rc<Mutex<Line>>(new Mutex<Line>(new Line(prompt, terminal, delay, tab)));
    }

    history(size: uint32, unique: boolean): void {
        let guard = this.line.value.lock();
        guard.value.history(size, unique);
    }

    read(data: owned<uint8[] | null>): string[] {
        const time = now(false);
        let guard = this.line.value.lock();
        return guard.value.read(move(data), time);
    }

    write(text: string): string[] {
        const time = now(false);
        let guard = this.line.value.lock();
        return guard.value.consume(text, false, time);
    }

    prompt(preserve: boolean): void {
        let guard = this.line.value.lock();
        guard.value.show(preserve);
    }

    output(): string {
        let guard = this.line.value.lock();
        return guard.value.output();
    }

    closed(): boolean {
        let guard = this.line.value.lock();
        return guard.value.ended;
    }

    getPrompt(): string {
        let guard = this.line.value.lock();
        return guard.value.prompt;
    }

    setPrompt(text: string): void {
        let guard = this.line.value.lock();
        guard.value.prompt = text;
    }

    close(): void {
        let guard = this.line.value.lock();
        guard.value.ended = true;
    }
}
