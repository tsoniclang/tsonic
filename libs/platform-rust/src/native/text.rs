use tsonic_runtime::Text;

#[inline]
pub fn unit_length(text: &str) -> u32 { tsonic_runtime::list::count(text.len()) }

#[inline]
pub fn scalar_at(text: &str, offset: u32) -> Option<u32> {
    text.get(offset as usize..)?.chars().next().map(u32::from)
}

pub fn slice_units(text: &str, first: u32, last: u32) -> Text {
    Text::from(&text[first as usize..last as usize])
}

pub fn scalar_text(code: u32) -> Text {
    let scalar = char::from_u32(code).expect("checked Unicode scalar");
    Text::from(&*scalar.encode_utf8(&mut [0; 4]))
}
