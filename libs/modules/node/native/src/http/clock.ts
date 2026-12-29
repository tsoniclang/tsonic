import { nativeNow } from "common:date/zone";
import { httpDate } from "common:date";

export function responseDate(): string {
    return httpDate(nativeNow());
}
