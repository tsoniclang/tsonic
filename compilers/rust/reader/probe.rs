// The native source files depend on the products Cargo selected in the project.
use super::{Checked, Json, SIGNATURES, array, direct, execute, local, node, package, path, run, string};
use std::{collections::{BTreeMap, BTreeSet}, env, fs, path::Path, process::Command};

pub(super) fn options(root: &Path, triple: &str, work: &Path) -> Checked<Vec<String>> {
    let build = root.join("target/tsonic/read/build");
    let config = format!("build.build-dir={}", serde_json::to_string(path(&build)?)?);
    let mut args = Vec::new();
    // Cargo expands templates in this setting.
    if !config.contains(['{', '}']) { args.extend(["--config".into(), config]); }
    args.extend(["--locked", "--offline", "--target", triple, "--target-dir", path(work)?,
        "--message-format", "json-render-diagnostics"].map(str::to_owned));
    Ok(args)
}

pub(super) fn flags() -> Vec<String> {
    if let Ok(encoded) = env::var("CARGO_ENCODED_RUSTDOCFLAGS") {
        if encoded.is_empty() { return vec![]; }
        return encoded.split('\x1f').map(str::to_owned).collect();
    }
    env::var("RUSTDOCFLAGS").unwrap_or_default().split_whitespace().map(str::to_owned).collect()
}

fn check(root: &Path, graph: &Json, edges: &[&Json], mut args: Vec<String>) -> Checked<String> {
    if edges.is_empty() { return Ok(String::new()); }
    let mut selected = BTreeSet::new();
    let mut features = Vec::new();
    let mut members = false;
    args.push("--lib".into());
    for edge in edges {
        let id = &edge["pkg"];
        if !selected.insert(string(id)?) { continue; }
        args.extend(["--package".into(), string(id)?.into()]);
        if array(&graph["workspace_members"])?.contains(id) {
            members = true;
            let name = string(&package(graph, id)?["name"])?;
            for feature in array(&node(graph, id)?["features"])? {
                features.push(format!("{name}/{}", string(feature)?));
            }
        }
    }
    if members { args.push("--no-default-features".into()); }
    if !features.is_empty() { args.extend(["--features".into(), features.join(",")]); }
    let words = std::iter::once("check").chain(args.iter().map(String::as_str)).collect::<Vec<_>>();
    run(root, "cargo", &words, false)
}

fn features(row: &Json) -> Checked<BTreeSet<&str>> {
    array(&row["features"])?.iter().map(string).collect()
}

fn externs(graph: &Json, edges: &[&Json], messages: &str) -> Checked<Vec<String>> {
    let mut products = BTreeMap::new();
    let mut folders = BTreeSet::new();
    for line in messages.lines().filter(|line| line.starts_with('{')) {
        let row: Json = serde_json::from_str(line)?;
        if row["reason"] != "compiler-artifact" { continue; }
        let is_macro = array(&row["target"]["kind"])?.iter().any(|kind| kind == "proc-macro");
        for name in array(&row["filenames"])? {
            let file = Path::new(string(name)?);
            let extension = file.extension().and_then(|s| s.to_str());
            if is_macro {
                if !matches!(extension, Some("so" | "dylib" | "dll")) { continue; }
            } else if extension != Some("rmeta") { continue; }
            folders.insert(path(file.parent().ok_or("Missing product folder")?)?.to_owned());
            let id = &row["package_id"];
            if edges.iter().any(|edge| edge["pkg"] == *id) && features(&row)? == features(node(graph, id)?)? {
                products.insert(string(id)?.to_owned(), string(name)?.to_owned());
            }
            break;
        }
    }
    let mut args = Vec::new();
    for edge in edges {
        let name = string(&edge["name"])?;
        let file = products.get(string(&edge["pkg"])?)
            .ok_or_else(|| format!("Cargo did not build the locked dependency {name}"))?;
        args.extend(["--extern".into(), format!("{name}={file}")]);
    }
    for folder in folders { args.extend(["-L".into(), format!("dependency={folder}")]); }
    Ok(args)
}

// Cargo supplies these variables when it starts Rustdoc itself.
fn rustdoc(pkg: &Json) -> Checked<Command> {
    let mut cmd = Command::new("rustdoc");
    let manifest = Path::new(string(&pkg["manifest_path"])?);
    cmd.env("CARGO_MANIFEST_PATH", manifest);
    cmd.env("CARGO_MANIFEST_DIR", manifest.parent().ok_or("Missing package folder")?);
    cmd.env("CARGO_CRATE_NAME", "tsonic_probe");
    for key in ["name", "version", "description", "homepage", "repository", "license", "license_file", "readme", "rust_version"] {
        cmd.env(format!("CARGO_PKG_{}", key.to_ascii_uppercase()), pkg[key].as_str().unwrap_or_default());
    }
    let authors = array(&pkg["authors"])?.iter().map(string).collect::<Checked<Vec<_>>>()?;
    cmd.env("CARGO_PKG_AUTHORS", authors.join(":"));
    let version = string(&pkg["version"])?;
    let release = version.split_once('+').map_or(version, |(release, _)| release);
    let (core, pre) = release.split_once('-').unwrap_or((release, ""));
    cmd.env("CARGO_PKG_VERSION_PRE", pre);
    for (field, value) in ["MAJOR", "MINOR", "PATCH"].into_iter().zip(core.split('.')) {
        cmd.env(format!("CARGO_PKG_VERSION_{field}"), value);
    }
    Ok(cmd)
}

pub(super) fn document(root: &Path, work: &Path, graph: &Json, source: (&[String], &str), output: &[&str]) -> Checked<String> {
    let (lines, triple) = source;
    let lib = work.join("lib.rs");
    fs::write(&lib, lines.join("\n"))?;
    let edges = direct(graph, root)?;
    let messages = check(root, graph, &edges, options(root, triple, work)?)?;
    let mut extra = externs(graph, &edges, &messages)?;
    let pkg = local(graph, root)?;
    for feature in array(&node(graph, &pkg["id"])?["features"])? {
        extra.extend(["--cfg".into(), format!("feature={feature}")]);
    }
    extra.extend(flags());
    let edition = string(&pkg["edition"])?;
    let mut args = vec![path(&lib)?, "--crate-type", "lib", "--crate-name", "tsonic_probe", "--edition",
        edition, "--target", triple, "-o", path(work)?];
    args.extend(extra.iter().map(String::as_str));
    args.extend(SIGNATURES.iter().chain(output));
    execute(root, rustdoc(pkg)?, &args, true)?;
    Ok(messages)
}
