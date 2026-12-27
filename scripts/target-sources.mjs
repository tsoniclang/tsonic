// Native command builds use the same source enumeration as bootstrap builds.
import { targetSources } from "@tsonic/host/build";

export function sources(add, map) {
    return targetSources(new URL("..", import.meta.url), add, map);
}
