pub fn local_text(count: i32, piece: &str) -> u32 {
    let mut output = String::new();
    for _ in 0..count { output.push_str(piece); }
    u32::try_from(output.len()).unwrap()
}

struct Writer { output: String }
impl Writer {
    fn put(&mut self, piece: &str) { self.output.push_str(piece); }
}

pub fn field_text(count: i32, piece: &str) -> u32 {
    let mut writer = Writer { output: String::new() };
    for _ in 0..count { writer.put(piece); }
    u32::try_from(writer.output.len()).unwrap()
}
