use tsonic_runtime::{Failure, Text};

#[inline]
pub fn unit_length(text: &str) -> u32 { tsonic_runtime::list::count(text.len()) }

#[inline]
pub fn scalar_at(text: &str, offset: u32) -> Option<u32> {
    text.get(offset as usize..)?.chars().next().map(u32::from)
}

pub fn slice_units(text: &Text, first: u32, last: u32) -> Result<Text, Failure> {
    text.range(first as usize..last as usize)
        .ok_or_else(|| Failure::new(Text::literal("The index is out of range"), "slice_units"))
}

pub fn scalar_text(code: u32) -> Result<Text, Failure> {
    let scalar = char::from_u32(code).ok_or_else(|| {
        Failure::new(Text::literal("The value is not a Unicode scalar"), "scalar_text")
    })?;
    Ok(Text::from(&*scalar.encode_utf8(&mut [0; 4])))
}
