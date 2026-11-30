const fs = require("fs");

function patch(file, find, replace) {
  let s = fs.readFileSync(file, "utf8");
  if (!s.includes(find)) {
    console.log("SKIP missing find in", file);
    return false;
  }
  if (s.includes(replace.trim().slice(0, 40)) && replace.length > 20) {
    // still apply if find exists
  }
  const next = s.replace(find, replace);
  if (next === s) {
    console.log("NOCHANGE", file);
    return false;
  }
  fs.writeFileSync(file, next);
  console.log("OK", file);
  return true;
}

patch(
  "lib/api.ts",
  `| "md"
  | "image"`,
  `| "md"
  | "code"
  | "image"`,
);

patch(
  "functions/types.ts",
  `| "md"
  | "image"`,
  `| "md"
  | "code"
  | "image"`,
);

patch(
  "functions/lib/permission-types.ts",
  `["docx", "doc", "xlsx", "xls", "pptx", "ppt", "pdf", "md"]`,
  `["docx", "doc", "xlsx", "xls", "pptx", "ppt", "pdf", "md", "code"]`,
);

patch(
  "components/enterprise/admin/role-groups/permission-rule-builder.tsx",
  `  { value: "md", label: "Markdown Document (*.md)" },
  { value: "image", label: "Media: Image (*.png, *.jpg, *.svg...)" },`,
  `  { value: "md", label: "Markdown Document (*.md)" },
  { value: "code", label: "Source Code / Text (*.ts, *.json, *.py, *.txt...)" },
  { value: "image", label: "Media: Image (*.png, *.jpg, *.svg...)" },`,
);

console.log("done batch1");
