
const schema = `
//////////////////////////////////////
// GROUP : New Group //
// [100:200:400:400] //
/////////////////////////////////////

model User {
  id Int @id
}
`;

const groupRegex = /\/{30,}\s*\n\/\/\s*GROUP\s*:\s*(.*?)\s*\/\/\s*\n\/\/\s*\[(.*?):(.*?):(.*?):(.*?)\]\s*\/\/\s*\n\/{30,}/g;

let match;
while ((match = groupRegex.exec(schema)) !== null) {
    console.log("Found group:", match[1], match[2], match[3], match[4], match[5]);
}

const label = "Test Group";
const x = 10, y = 20, w = 300, h = 400;
const generated = `//////////////////////////////////////\n// GROUP : ${label} //\n// [${x}:${y}:${w}:${h}] //\n/////////////////////////////////////`;

console.log("Generated:", JSON.stringify(generated));

groupRegex.lastIndex = 0;
const match2 = groupRegex.exec(generated);
if (match2) {
    console.log("Matched generated:", match2[1], match2[2], match2[3], match2[4], match2[5]);
} else {
    console.log("Did not match generated");
}
