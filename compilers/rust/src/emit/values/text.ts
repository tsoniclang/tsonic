import { type uint32 } from "@platform/core";
import { widthOf, signedInteger } from "@types/domains/numbers";
import { type Kind, floating, kindChar, kindBoolean, numeric } from "@types/domains/domains";
export function bound(kind: Kind): uint32 {
    if (kind.same(kindBoolean)) {
        return 5;
    }
    if (kind.same(kindChar)) {
        return 4;
    }
    const domain = numeric(kind);
    if (domain === null || floating(domain)) {
        return 0;
    }
    const bits = widthOf(domain);
    const signed = signedInteger(domain);
    if (bits === 8) {
        return signed ? 4 : 3;
    }
    if (bits === 16) {
        return signed ? 6 : 5;
    }
    if (bits === 32) {
        return signed ? 11 : 10;
    }
    if (bits === 64) {
        return 20;
    }
    return signed ? 40 : 39;
}
