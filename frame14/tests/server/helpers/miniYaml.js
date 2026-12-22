// Just enough YAML for the add-on's own files (config.yaml,
// translations/en.yaml), for the tests that hold them: block maps and lists
// by indentation, `- key: value` list items, plain, single- and double-quoted
// scalars, and `[]` / `{}`. No anchors, flow collections with contents or
// block scalars (`|`, `>`) — it throws on those rather than guess, so a file
// that grows past this subset fails its test loudly.

function scalar(raw, where) {
  const text = raw.trim();
  if (text === "[]") return [];
  if (text === "{}") return {};
  if (text.startsWith('"')) {
    if (!text.endsWith('"') || text.length < 2) throw new Error(`unclosed string at ${where}`);
    return JSON.parse(text);
  }
  if (text.startsWith("'")) {
    if (!text.endsWith("'") || text.length < 2) throw new Error(`unclosed string at ${where}`);
    return text.slice(1, -1).replace(/''/g, "'");
  }
  if (/^[|>[{&*!]/.test(text)) throw new Error(`unsupported YAML at ${where}: ${text}`);
  if (/^-?\d+$/.test(text)) return Number(text);
  if (text === "true" || text === "false") return text === "true";
  if (text === "null" || text === "~") return null;
  return text;
}

/** `key: rest` → [key, rest]; `key:` → [key, ""]; else null. */
function keyOf(text) {
  const match = text.match(/^([A-Za-z0-9_.-]+):(?:\s+(.*))?$/);
  return match ? [match[1], match[2] ?? ""] : null;
}

export function parseYaml(source) {
  const lines = source
    .split("\n")
    .map((line, i) => ({ indent: line.search(/\S/), text: line.trim(), at: i + 1 }))
    .filter((l) => l.indent >= 0 && !l.text.startsWith("#"));
  let i = 0;

  function block(indent) {
    if (i >= lines.length || lines[i].indent < indent) return null;
    return lines[i].text.startsWith("- ") || lines[i].text === "-" ? list(lines[i].indent) : map(lines[i].indent);
  }

  function value(rest, parentIndent, at) {
    if (rest !== "") return scalar(rest, `line ${at}`);
    if (i < lines.length && lines[i].indent > parentIndent) return block(lines[i].indent);
    // `- key:` items sit at the key's own indent in a list.
    if (i < lines.length && lines[i].indent === parentIndent && lines[i].text.startsWith("- ")) {
      return list(parentIndent);
    }
    return null;
  }

  function map(indent, into = {}) {
    while (i < lines.length && lines[i].indent === indent && !lines[i].text.startsWith("- ")) {
      const line = lines[i];
      const kv = keyOf(line.text);
      if (!kv) throw new Error(`expected a key at line ${line.at}: ${line.text}`);
      i += 1;
      into[kv[0]] = value(kv[1], indent, line.at);
    }
    if (i < lines.length && lines[i].indent > indent) {
      throw new Error(`unexpected indent at line ${lines[i].at}`);
    }
    return into;
  }

  function list(indent) {
    const items = [];
    while (i < lines.length && lines[i].indent === indent && lines[i].text.startsWith("- ")) {
      const line = lines[i];
      const rest = line.text.slice(2);
      const kv = keyOf(rest);
      if (kv) {
        // A map item: its first key on the dash's line, the rest under it.
        const itemIndent = indent + 2;
        lines[i] = { indent: itemIndent, text: rest, at: line.at };
        items.push(map(itemIndent));
      } else {
        i += 1;
        items.push(scalar(rest, `line ${line.at}`));
      }
    }
    return items;
  }

  const result = map(0);
  if (i < lines.length) throw new Error(`could not read line ${lines[i].at}: ${lines[i].text}`);
  return result;
}
