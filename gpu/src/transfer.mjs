export {
    unavailable as staging, unavailable as fill, unavailable as copyTo, unavailable as stageWrite, unavailable as stageRead
} from "./memory.mjs";

import { unavailable } from "./memory.mjs";

export class Staging {
    constructor() { unavailable(); }
    count() { unavailable(); }
    load() { unavailable(); }
    store() { unavailable(); }
}
