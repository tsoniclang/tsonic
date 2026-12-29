import { setDefaultHighWaterMark } from "node:stream";

setDefaultHighWaterMark(false, 4294967296);
setDefaultHighWaterMark(true, 4294967296);
