import { ThreadBound, Send } from "lang:capabilities";

class Window implements ThreadBound {}
class Parcel implements Send {
    window: Window;
    constructor() { this.window = new Window(); }
}

export function main(): void { const item = new Parcel(); }
