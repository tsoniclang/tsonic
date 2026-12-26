// One complete module on stdin. A shader refusal is a byte offset, a tab
// and a message on stdout. Tool and invocation failures use stderr.
use naga::valid::{Capabilities, ValidationFlags, Validator};
use std::io::{self, Read};
use std::process::ExitCode;

type Diagnostic = (usize, String);

fn capabilities(args: impl Iterator<Item = String>) -> Result<Capabilities, String> {
    // WGSL packing builtins operate on f32 even without the f16 extension.
    let mut flags = Capabilities::SHADER_FLOAT16_IN_FLOAT32;
    for arg in args {
        flags |= match arg.as_str() {
            "float16" => Capabilities::SHADER_FLOAT16,
            "int64" => Capabilities::SHADER_INT64,
            "waves" => Capabilities::SUBGROUP,
            "subgroup-barrier" => Capabilities::SUBGROUP | Capabilities::SUBGROUP_BARRIER,
            _ => return Err(format!("unknown shader feature {arg}")),
        };
    }
    Ok(flags)
}

fn offset(span: naga::Span) -> usize {
    span.to_range().map_or(0, |range| range.start)
}

fn validate(text: &str, features: Capabilities) -> Result<(), Diagnostic> {
    let module = naga::front::wgsl::parse_str(text).map_err(|error| {
        let start = error.labels().next().map_or(0, |(span, _)| offset(span));
        (start, error.emit_to_string(text))
    })?;
    Validator::new(ValidationFlags::all(), features)
        .validate(&module)
        .map_err(|error| {
            let start = error.spans().next().map_or(0, |(span, _)| offset(*span));
            (start, error.emit_to_string(text))
        })?;
    if module.entry_points.len() != 1
        || module.entry_points[0].name != "main"
        || module.entry_points[0].stage != naga::ShaderStage::Compute
    {
        return Err((0, "expected one compute entry named main".into()));
    }
    Ok(())
}

fn run() -> Result<ExitCode, String> {
    let flags = capabilities(std::env::args().skip(1))?;
    let mut text = String::new();
    io::stdin().read_to_string(&mut text).map_err(|e| e.to_string())?;
    if let Err((byte, message)) = validate(&text, flags) {
        println!("{byte}\t{message}");
        return Ok(ExitCode::FAILURE);
    }
    Ok(ExitCode::SUCCESS)
}

fn main() -> ExitCode {
    run().unwrap_or_else(|error| {
        eprintln!("{error}");
        ExitCode::from(2)
    })
}
