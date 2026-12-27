import { unavailable } from "./memory.mjs";

export class Mark {
    constructor() { unavailable(); }
    reached() { unavailable(); }
    until() { unavailable(); }
}

export { unavailable as mark, unavailable as after, unavailable as record, unavailable as replay };
