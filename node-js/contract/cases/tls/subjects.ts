import { PeerCertificate, checkServerIdentity } from "node:tls";
import { stdout } from "node:process";

export function main(): void {
    const matchCn: Error | null = checkServerIdentity("local.test", new PeerCertificate("CN=local.test, O=Example", "issuer", "", "", "", ""));
    if (matchCn !== null) {
        throw new Error("expected CN=local.test, O=Example to match");
    }

    const matchPlain: Error | null = checkServerIdentity("local.test", new PeerCertificate("local.test", "issuer", "", "", "", ""));
    if (matchPlain !== null) {
        throw new Error("expected local.test subject to match");
    }

    const brokenSubject: Error | null = checkServerIdentity("local.test", new PeerCertificate("{broken", "issuer", "", "", "", ""));
    if (brokenSubject === null) {
        throw new Error("expected ERR_TLS_CERT_ALTNAME_INVALID");
    }
    if (!brokenSubject.message.startsWith("ERR_TLS_CERT_ALTNAME_INVALID:")) {
        throw new Error("unexpected error for broken subject");
    }

    const otherAltName: Error | null = checkServerIdentity("local.test", new PeerCertificate("CN=local.test, O=Example", "issuer", "DNS:other.test", "", "", ""));
    if (otherAltName === null) {
        throw new Error("expected ERR_TLS_CERT_ALTNAME_INVALID");
    }
    if (!otherAltName.message.startsWith("ERR_TLS_CERT_ALTNAME_INVALID:")) {
        throw new Error("unexpected error for other alt name");
    }

    const brokenAltName: Error | null = checkServerIdentity("local.test", new PeerCertificate("CN=local.test, O=Example", "issuer", "DNS:\"broken", "", "", ""));
    if (brokenAltName === null) {
        throw new Error("expected ERR_TLS_CERT_ALTNAME_FORMAT");
    }
    if (!brokenAltName.message.startsWith("ERR_TLS_CERT_ALTNAME_FORMAT:")) {
        throw new Error("unexpected error for broken alt name");
    }

    stdout().write("subjects ok\n");
}
