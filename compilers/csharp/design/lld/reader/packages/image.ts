import { design } from "../../design.js";
import { Bytes } from "./bytes";

export class Image {
    readonly start: uint32;
    readonly length: uint32;
    constructor(b: Bytes) {
        design();
    }
}
