import { extensionFromFileName, prettierParserForExt } from "@/components/editor/code-language";

export type FormatResult =
  | { ok: true; text: string }
  | { ok: false; message: string };

function normalizeIndent(text: string, indent = "  "): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let depth = 0;
  const openers = /[{[(]\s*$/;
  const closers = /^\s*[}\])]/;

  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return "";
      if (closers.test(trimmed)) depth = Math.max(0, depth - 1);
      const out = indent.repeat(depth) + trimmed;
      if (openers.test(trimmed)) depth += 1;
      return out;
    })
    .join("\n");
}

async function loadPrettier() {
  const prettier = await import("prettier/standalone");
  const [
    babel,
    typescript,
    html,
    postcss,
    yaml,
    estree,
  ] = await Promise.all([
    import("prettier/plugins/babel"),
    import("prettier/plugins/typescript"),
    import("prettier/plugins/html"),
    import("prettier/plugins/postcss"),
    import("prettier/plugins/yaml"),
    import("prettier/plugins/estree"),
  ]);
  return {
    prettier,
    plugins: [babel, typescript, html, postcss, yaml, estree],
  };
}

export async function formatCodeText(fileName: string, source: string): Promise<FormatResult> {
  const ext = extensionFromFileName(fileName);
  const parser = prettierParserForExt(ext);

  if (!parser) {
    return { ok: true, text: normalizeIndent(source) };
  }

  try {
    const { prettier, plugins } = await loadPrettier();
    const text = await prettier.format(source, {
      parser,
      plugins,
      printWidth: 100,
      tabWidth: 2,
      singleQuote: false,
      trailingComma: "es5",
      endOfLine: "lf",
    });
    return { ok: true, text };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export function beautifyJson(source: string): FormatResult {
  try {
    const parsed = JSON.parse(source);
    return { ok: true, text: JSON.stringify(parsed, null, 2) + "\n" };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export function minifyJson(source: string): FormatResult {
  try {
    const parsed = JSON.parse(source);
    return { ok: true, text: JSON.stringify(parsed) };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}
