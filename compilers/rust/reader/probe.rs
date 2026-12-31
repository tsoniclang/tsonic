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

fn is_macro(pkg: &Json) -> Checked<bool> {
    for target in array(&pkg["targets"])? {
        if array(&target["kind"])?.iter().any(|item| item == "proc-macro") { return Ok(true); }
    }
    Ok(false)
}

fn described<'a>(graph: &'a Json, label: &str) -> Checked<&'a Json> {
    let name = label.split(" (").next().unwrap_or_default();
    let mut candidates = vec![];
    for pkg in array(&graph["packages"])? {
        if format!("{} v{}", string(&pkg["name"])?, string(&pkg["version"])?) == name { candidates.push(pkg); }
    }
    if candidates.len() == 1 { return Ok(candidates[0]); }
    for pkg in candidates {
        if pkg["source"].is_null() {
            let file = Path::new(string(&pkg["manifest_path"])?);
            let folder = path(file.parent().ok_or("Missing package folder")?)?;
            if label.ends_with(&format!("({folder})")) { return Ok(pkg); }
        } else if string(&pkg["source"])?.starts_with("registry+") && label == name { return Ok(pkg); }
    }
    Err(format!("Unknown Cargo feature package {label}").into())
}

// The workspace graph unifies features across targets, members and tests.
// Only Cargo knows which features the selected application builds normally.
pub(super) fn select_features(root: &Path, triple: &str, graph: &mut Json) -> Checked<()> {
    let app = string(&local(graph, root)?["id"])?;
    let rows = run(root, "cargo", &["tree", "--locked", "--offline", "--target", triple, "--package", app,
        "--edges", "normal", "--prefix", "depth", "--format", "\t{p}\t{f}\t"], false)?;
    let mut selected = BTreeMap::new();
    let mut host = None;
    for line in rows.lines().filter(|line| !line.is_empty()) {
        let mut fields = line.split('\t');
        let depth = fields.next().ok_or("Missing Cargo depth")?.parse::<usize>()?;
        if host.is_some_and(|start| depth > start) { continue; }
        let label = fields.next().ok_or("Missing Cargo package")?;
        let values = fields.next().ok_or("Missing Cargo features")?;
        let pkg = described(graph, label)?;
        host = is_macro(pkg)?.then_some(depth);
        let names = values.split(',').filter(|s| !s.is_empty()).collect::<Vec<_>>();
        selected.insert(string(&pkg["id"])?.to_owned(), serde_json::to_value(names)?);
    }
    if !selected.contains_key(app) { return Err("Missing Cargo application features".into()); }
    for row in graph["resolve"]["nodes"].as_array_mut().ok_or("Missing resolved graph")? {
        let Some(features) = selected.get(string(&row["id"])?) else { continue; };
        row["features"] = features.clone();
        row["deps"].as_array_mut().ok_or("Missing dependencies")?.retain(|dep| {
            dep["pkg"].as_str().is_some_and(|id| selected.contains_key(id)) ||
                dep["dep_kinds"].as_array().is_some_and(|kinds| kinds.iter().any(|k| !k["kind"].is_null()))
        });
    }
    Ok(())
}

#[derive(Default)]
struct Group {
    packages: Vec<String>,
    features: Vec<String>,
}

fn check(root: &Path, graph: &Json, edges: &[&Json], options: Vec<String>) -> Checked<String> {
    let mut groups = BTreeMap::<_, Group>::new();
    let mut selected = BTreeSet::new();
    for edge in edges {
        let id = &edge["pkg"];
        if !selected.insert(string(id)?) { continue; }
        let pkg = package(graph, id)?;
        let action = if is_macro(pkg)? { "build" } else { "check" };
        let member = array(&graph["workspace_members"])?.contains(id);
        let group = groups.entry((action, member)).or_default();
        group.packages.extend(["--package".into(), string(id)?.into()]);
        if member {
            let name = string(&pkg["name"])?;
            for feature in array(&node(graph, id)?["features"])? {
                group.features.push(format!("{name}/{}", string(feature)?));
            }
        }
    }
    let mut messages = vec![];
    for ((action, member), mut group) in groups {
        let mut args = options.clone();
        args.push("--lib".into());
        args.append(&mut group.packages);
        if member { args.push("--no-default-features".into()); }
        if !group.features.is_empty() { args.extend(["--features".into(), group.features.join(",")]); }
        let words = std::iter::once(action).chain(args.iter().map(String::as_str)).collect::<Vec<_>>();
        messages.push(run(root, "cargo", &words, false)?);
    }
    Ok(messages.join("\n"))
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
