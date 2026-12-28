import { ConnectOptions, PeerCertificate, SecureContextOptions, ServerOptions } from "node:tls";
import { stdout } from "node:process";

function checkConnect(): void {
    const defaults = new ConnectOptions("initial.test", 443);
    if (defaults.host !== "initial.test") throw new Error("ConnectOptions.host");
    if (defaults.cert !== null) throw new Error("ConnectOptions.cert");
    if (defaults.ciphers !== null) throw new Error("ConnectOptions.ciphers");
    if (defaults.ecdhCurve !== null) throw new Error("ConnectOptions.ecdhCurve");
    if (defaults.key !== null) throw new Error("ConnectOptions.key");
    if (defaults.maxVersion !== null) throw new Error("ConnectOptions.maxVersion");
    if (defaults.minVersion !== null) throw new Error("ConnectOptions.minVersion");
    if (defaults.passphrase !== null) throw new Error("ConnectOptions.passphrase");
    if (defaults.pfx !== null) throw new Error("ConnectOptions.pfx");
    if (defaults.rejectUnauthorized !== null) throw new Error("ConnectOptions.rejectUnauthorized");
    if (defaults.secureProtocol !== null) throw new Error("ConnectOptions.secureProtocol");
    if (defaults.sigalgs !== null) throw new Error("ConnectOptions.sigalgs");

    let options = new ConnectOptions("initial.test", 443);
    options.host = "updated.test";
    options.cert = "cert-data";
    options.ciphers = "cipher-data";
    options.ecdhCurve = "curve-data";
    options.key = "key-data";
    options.maxVersion = "TLSv1.3";
    options.minVersion = "TLSv1.2";
    options.passphrase = "pass-data";
    options.pfx = "pfx-data";
    options.rejectUnauthorized = false;
    options.secureProtocol = "protocol-data";
    options.sigalgs = "sig-data";
    options.port = 0;
    if (options.host !== "updated.test") throw new Error("ConnectOptions.host update");
    if ((options.cert ?? "") !== "cert-data") throw new Error("ConnectOptions.cert update");
    if ((options.ciphers ?? "") !== "cipher-data") throw new Error("ConnectOptions.ciphers update");
    if ((options.ecdhCurve ?? "") !== "curve-data") throw new Error("ConnectOptions.ecdhCurve update");
    if ((options.key ?? "") !== "key-data") throw new Error("ConnectOptions.key update");
    if ((options.maxVersion ?? "") !== "TLSv1.3") throw new Error("ConnectOptions.maxVersion update");
    if ((options.minVersion ?? "") !== "TLSv1.2") throw new Error("ConnectOptions.minVersion update");
    if ((options.passphrase ?? "") !== "pass-data") throw new Error("ConnectOptions.passphrase update");
    if (options.pfx === null) throw new Error("ConnectOptions.pfx update");
    if ((options.rejectUnauthorized ?? true) !== false) throw new Error("ConnectOptions.rejectUnauthorized update");
    if ((options.secureProtocol ?? "") !== "protocol-data") throw new Error("ConnectOptions.secureProtocol update");
    if ((options.sigalgs ?? "") !== "sig-data") throw new Error("ConnectOptions.sigalgs update");
    if (options.port !== 0) throw new Error("ConnectOptions.port low");
    options.port = 65535;
    if (options.port !== 65535) throw new Error("ConnectOptions.port high");
}

function checkSecure(): void {
    const defaults = new SecureContextOptions();
    if (defaults.ca !== null) throw new Error("SecureContextOptions.ca");
    if (defaults.ciphers !== null) throw new Error("SecureContextOptions.ciphers");
    if (defaults.ecdhCurve !== null) throw new Error("SecureContextOptions.ecdhCurve");
    if (defaults.maxVersion !== null) throw new Error("SecureContextOptions.maxVersion");
    if (defaults.minVersion !== null) throw new Error("SecureContextOptions.minVersion");
    if (defaults.passphrase !== null) throw new Error("SecureContextOptions.passphrase");
    if (defaults.pfx !== null) throw new Error("SecureContextOptions.pfx");
    if (defaults.secureProtocol !== null) throw new Error("SecureContextOptions.secureProtocol");
    if (defaults.sigalgs !== null) throw new Error("SecureContextOptions.sigalgs");

    let options = new SecureContextOptions();
    options.ca = "ca-data";
    options.ciphers = "cipher-data";
    options.ecdhCurve = "curve-data";
    options.maxVersion = "TLSv1.3";
    options.minVersion = "TLSv1.2";
    options.passphrase = "pass-data";
    options.pfx = "pfx-data";
    options.secureProtocol = "protocol-data";
    options.sigalgs = "sig-data";
    if ((options.ca ?? "") !== "ca-data") throw new Error("SecureContextOptions.ca update");
    if ((options.ciphers ?? "") !== "cipher-data") throw new Error("SecureContextOptions.ciphers update");
    if ((options.ecdhCurve ?? "") !== "curve-data") throw new Error("SecureContextOptions.ecdhCurve update");
    if ((options.maxVersion ?? "") !== "TLSv1.3") throw new Error("SecureContextOptions.maxVersion update");
    if ((options.minVersion ?? "") !== "TLSv1.2") throw new Error("SecureContextOptions.minVersion update");
    if ((options.passphrase ?? "") !== "pass-data") throw new Error("SecureContextOptions.passphrase update");
    if (options.pfx === null) throw new Error("SecureContextOptions.pfx update");
    if ((options.secureProtocol ?? "") !== "protocol-data") throw new Error("SecureContextOptions.secureProtocol update");
    if ((options.sigalgs ?? "") !== "sig-data") throw new Error("SecureContextOptions.sigalgs update");
}

function checkServer(): void {
    const defaults = new ServerOptions();
    if (defaults.alpnProtocols !== null) throw new Error("ServerOptions.alpnProtocols");
    if (defaults.ca !== null) throw new Error("ServerOptions.ca");
    if (defaults.cert !== null) throw new Error("ServerOptions.cert");
    if (defaults.ciphers !== null) throw new Error("ServerOptions.ciphers");
    if (defaults.ecdhCurve !== null) throw new Error("ServerOptions.ecdhCurve");
    if (defaults.key !== null) throw new Error("ServerOptions.key");
    if (defaults.maxVersion !== null) throw new Error("ServerOptions.maxVersion");
    if (defaults.minVersion !== null) throw new Error("ServerOptions.minVersion");
    if (defaults.passphrase !== null) throw new Error("ServerOptions.passphrase");
    if (defaults.pfx !== null) throw new Error("ServerOptions.pfx");
    if (defaults.rejectUnauthorized !== null) throw new Error("ServerOptions.rejectUnauthorized");
    if (defaults.requestCert !== null) throw new Error("ServerOptions.requestCert");
    if (defaults.secureProtocol !== null) throw new Error("ServerOptions.secureProtocol");
    if (defaults.sigalgs !== null) throw new Error("ServerOptions.sigalgs");
    if (defaults.ticketKeys !== null) throw new Error("ServerOptions.ticketKeys");

    let options = new ServerOptions();
    const alpn: string[] = ["h2", "http/1.1"];
    const bytes: uint8[] = [1, 2, 3];
    options.alpnProtocols = move(alpn);
    options.ca = "ca-data";
    options.cert = "cert-data";
    options.ciphers = "cipher-data";
    options.ecdhCurve = "curve-data";
    options.key = "key-data";
    options.maxVersion = "TLSv1.3";
    options.minVersion = "TLSv1.2";
    options.passphrase = "pass-data";
    options.pfx = "pfx-data";
    options.rejectUnauthorized = false;
    options.requestCert = true;
    options.secureProtocol = "protocol-data";
    options.sigalgs = "sig-data";
    options.ticketKeys = move(bytes);
    if (options.alpnProtocols === null) throw new Error("ServerOptions.alpnProtocols update");
    if ((options.ca ?? "") !== "ca-data") throw new Error("ServerOptions.ca update");
    if ((options.cert ?? "") !== "cert-data") throw new Error("ServerOptions.cert update");
    if ((options.ciphers ?? "") !== "cipher-data") throw new Error("ServerOptions.ciphers update");
    if ((options.ecdhCurve ?? "") !== "curve-data") throw new Error("ServerOptions.ecdhCurve update");
    if ((options.key ?? "") !== "key-data") throw new Error("ServerOptions.key update");
    if ((options.maxVersion ?? "") !== "TLSv1.3") throw new Error("ServerOptions.maxVersion update");
    if ((options.minVersion ?? "") !== "TLSv1.2") throw new Error("ServerOptions.minVersion update");
    if ((options.passphrase ?? "") !== "pass-data") throw new Error("ServerOptions.passphrase update");
    if (options.pfx === null) throw new Error("ServerOptions.pfx update");
    if ((options.rejectUnauthorized ?? true) !== false) throw new Error("ServerOptions.rejectUnauthorized update");
    if ((options.requestCert ?? false) !== true) throw new Error("ServerOptions.requestCert update");
    if ((options.secureProtocol ?? "") !== "protocol-data") throw new Error("ServerOptions.secureProtocol update");
    if ((options.sigalgs ?? "") !== "sig-data") throw new Error("ServerOptions.sigalgs update");
    if (options.ticketKeys === null) throw new Error("ServerOptions.ticketKeys update");
}

function checkPeerCertificate(): void {
    const cert = new PeerCertificate("subject-data", "issuer-data", "san-data", "from-data", "to-data", "fingerprint-data");
    if (cert.subject !== "subject-data") throw new Error("PeerCertificate.subject");
    if (cert.issuer !== "issuer-data") throw new Error("PeerCertificate.issuer");
    if (cert.subjectAltName !== "san-data") throw new Error("PeerCertificate.subjectAltName");
    if (cert.validFrom !== "from-data") throw new Error("PeerCertificate.validFrom");
    if (cert.validTo !== "to-data") throw new Error("PeerCertificate.validTo");
    if (cert.fingerprint256 !== "fingerprint-data") throw new Error("PeerCertificate.fingerprint256");
}

export function main(): void {
    checkConnect();
    checkSecure();
    checkServer();
    checkPeerCertificate();
    stdout().write("tlsopts ok\n");
}
