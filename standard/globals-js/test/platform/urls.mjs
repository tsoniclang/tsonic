// Inputs for the URL parser and its setters. The oracle is the URL of Node.
const inputs = [
    "http://example.com", "HTTP://EXAMPLE.com:80/a/b?c#d", "https://u:p@host:443/x", "https://a%20b:c@d@host:8080/",
    "http://[::1]:8080/p", "http://[1:0:0:2::3:0]/", "http://[::ffff:192.168.0.1]/", "http://192.168.0.1/",
    "http://0x7f.1/", "http://0300.0250.0.1/", "http://4294967295/", "http://4294967296/", "http://1.2.3.4.5/",
    "http://999/", "http://foo.09/", "http://example.com./", "http://ex%41mple.com/", "http://a b/", "http://[::1/",
    "http://:80/", "http://@/", "http://user@/", "http://host:65536/", "http://host:abc/", "http://host:/",
    "http:\\\\host\\path\\..\\x", "http:/example", "http:example", "//no-base", "", "   http://trim.me/  ",
    "ht\ttp://ta\nb.com/", "file:///C:/a/../..", "file://localhost/etc", "file:c|/x", "file://C:/x", "file:/a",
    "file:", "mailto:someone@example.org", "data:text/plain,a b ?q=1#f f", "sc://x/./..", "sc:/a/b", "sc://",
    "sc:", "sc://a@b:1/", "non-spec:/.//p", "blob:https://example.com/uuid", "blob:nothing", "ws://h/p?a='\"<>",
    "sc://h/p?a='\"<>", "http://h/a'\"<>`{}|^[]?b'`{}#c`\"<> ", "http://h/%2e/%2E%2e/x", "http://h/é/😃?é#é",
    "http://💡.com/", "http://ς.gr/", "http://xn--a.ß.de/", "http://xn--ds8h.com/", "http://ab--é.de/",
    "http://-é-.de/", "http://مثال1١/", "http://a\u200Cb.com/", "http://é" + "z".repeat(130) + ".test/",
    "http://xn--a.com/", "http://Bücher.example", "http://faß.de/", "http://例え.テスト",
    "http://xn--bcher-kva.de/", "1http://x", "ftp://h:21/", "wss://h:443/", "javascript:alert(1)", "http://a.b.c?",
    "http://a.b.c#", "http://%zz/", "http://[v1.x]/", "http://[::1]x/"
];
const base = "http://user:pass@base.example:8080/dir/sub/file?query#frag";
const relative = [
    "", "a", "./a", "../a", "../../../../a", "/a", "//other/a", "\\\\other\\a", "?q", "#f", "http:a", "https:a",
    "g;x?y#s", ".", "..", "./", "a/.%2E/b"
];
const fileBase = "file:///C:/dir/file";
const fileRelative = ["", "a", "/a", "D|/x", "?q", "#f", "//host/share", "/..", ".."];
export const pairs = [
    ...inputs.map(input => [input, null]),
    ...relative.map(input => [input, base]),
    ...fileRelative.map(input => [input, fileBase]),
    ["#f", "mailto:a@b"], ["x", "mailto:a@b"], ["x", "not a url"], ["../x", "sc://h/a/b"], ["x", "sc:/a/b"]
];

const starts = ["http://u:p@h.example:81/a/b?c=1#d", "file:///x/y", "sc://h:5/p", "mailto:a@b.c", "sc:/p"];
const values = {
    protocol: ["https", "file", "sc2", "ws:", "1bad", ""],
    username: ["", "me@x", "a:b"],
    password: ["", "s ecret"],
    host: ["", "other", "other:99", "other:abc", "other:80", "[::2]:1", "a/b", ":5", "h:65536", "1.2.3.999"],
    hostname: ["", "new", "new:99", "0x10"],
    port: ["", "8", "65536", "12ab", "ab", "80"],
    pathname: ["", "x", "/y/../z", "?a#b", "\\q"],
    search: ["", "?", "q=1&r=2", "?a b#c'"],
    hash: ["", "#", "x y", "#a#b"]
};
export const changes = starts.flatMap(start => Object.entries(values).flatMap(([name, list]) => list.map(value => [start, name, value])));
