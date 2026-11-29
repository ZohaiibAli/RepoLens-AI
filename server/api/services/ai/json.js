// api/services/ai/json.js
//
// Models are asked for strict JSON but do not always deliver it: code fences,
// leading prose, or output cut off by the token limit. These helpers recover what
// is genuinely there and never invent the rest.

function stripFences(text) {
  const fenced = text.match(/^\s*```(?:json)?\s*\n([\s\S]*?)\n?```\s*$/i);
  return fenced ? fenced[1] : text;
}

/** Index of the brace closing the object that opens at `start`, or -1 if cut off. */
function matchingBrace(text, start) {
  let depth = 0;
  let inString = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}

function parseObject(text) {
  const body = stripFences(String(text).trim());
  try {
    const value = JSON.parse(body);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {
    // Fall through to locating the object inside surrounding prose.
  }

  for (let start = body.indexOf("{"); start !== -1; start = body.indexOf("{", start + 1)) {
    const end = matchingBrace(body, start);
    // The outermost object never closes: the reply was truncated. Digging into its
    // children would silently return a fragment, so report failure instead.
    if (end === -1) break;
    try {
      return JSON.parse(body.slice(start, end + 1));
    } catch {
      // Not valid from this position; try the next one.
    }
  }

  throw new SyntaxError("Model did not return a valid JSON object");
}

/**
 * Parses `{ "<key>": [ {...}, ... ] }`. If the reply was truncated, every object
 * that completed before the cut-off is still returned.
 */
function parseArrayField(text, key) {
  try {
    const value = parseObject(text);
    if (Array.isArray(value[key])) return value[key];
  } catch {
    // Salvage below.
  }

  const marker = new RegExp(`"${key}"\\s*:\\s*\\[`).exec(text);
  if (!marker) throw new SyntaxError(`Model response is missing the "${key}" array`);

  const items = [];
  let cursor = marker.index + marker[0].length;
  while (cursor < text.length) {
    const next = text.slice(cursor).search(/[{\]]/);
    if (next === -1 || text[cursor + next] === "]") break;
    const start = cursor + next;
    const end = matchingBrace(text, start);
    if (end === -1) break;
    try {
      items.push(JSON.parse(text.slice(start, end + 1)));
    } catch {
      // Skip one malformed entry, keep the others.
    }
    cursor = end + 1;
  }

  if (!items.length) throw new SyntaxError(`No complete entries in the "${key}" array`);
  return items;
}

module.exports = { parseObject, parseArrayField };
