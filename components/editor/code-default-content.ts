/** Starter templates for newly created code files by extension. */
export function defaultCodeContent(ext: string): string {
  switch (ext.replace(/^\./, "").toLowerCase()) {
    case "html":
    case "htm":
      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Document</title>
</head>
<body>
  
</body>
</html>
`;
    case "css":
    case "scss":
    case "less":
      return `/* styles */

body {
  margin: 0;
}
`;
    case "json":
      return `{
  
}
`;
    case "php":
      return `<?php

echo "Hello from CIZHENYU Office";
`;
    case "py":
      return `# Start coding...

print("Hello from CIZHENYU Office")
`;
    case "sql":
      return `-- Start writing SQL...

SELECT 1;
`;
    case "js":
    case "mjs":
    case "cjs":
      return `// Start coding...

console.log("Hello from CIZHENYU Office");
`;
    case "ts":
    case "tsx":
      return `// Start coding...

console.log("Hello from CIZHENYU Office");
`;
    case "txt":
    case "log":
    default:
      return "";
  }
}
