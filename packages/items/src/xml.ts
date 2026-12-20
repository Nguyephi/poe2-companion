/**
 * A small, tolerant XML reader: enough for Path of Building files, with no dependency and the same
 * result in the browser and Node. It keeps elements, attributes and text; it skips the declaration,
 * comments and doctype, and never throws on a stray `<` or a close tag that does not match.
 */

export interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  children: XmlElement[];
  /** The element's own text, entities decoded and trimmed. */
  text: string;
}

// Each construct runs to the end of the text when its terminator is missing, so that every
// character is read once: hostile input cannot make the reader slow down quadratically.
const TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<\?[\s\S]*?(?:\?>|$)|<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<![^>]*>?|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[^\s=/<>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+|<)/g;
const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const NAMED = new Map([
  ["lt", "<"],
  ["gt", ">"],
  ["amp", "&"],
  ["quot", '"'],
  ["apos", "'"],
]);
/** Build files are about six levels deep; this bounds the work for each close tag. */
const MAX_DEPTH = 256;

function decode(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] !== "#") return NAMED.get(body) ?? entity;
    const code =
      body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : Number(body.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

export function readXml(xml: string): XmlElement {
  const top: XmlElement = { name: "", attributes: {}, children: [], text: "" };
  const open: XmlElement[] = [top];
  const current = () => open[open.length - 1] ?? top;
  const raw = new Map<XmlElement, string>();
  const addText = (text: string) => raw.set(current(), (raw.get(current()) ?? "") + text);

  for (const [, cdata, closing, name, attributes, selfClosing, text] of xml.matchAll(TOKEN)) {
    if (cdata !== undefined) addText(cdata);
    else if (text !== undefined) addText(decode(text));
    else if (name === undefined)
      continue; // declaration, comment or doctype
    else if (closing) {
      // Close up to the nearest open element of that name; ignore a close tag with none.
      let at = open.length - 1;
      while (at > 0 && open[at]?.name !== name) at--;
      if (at > 0) open.length = at;
    } else {
      // No prototype, so that names such as "__proto__" are ordinary attributes.
      const element: XmlElement = {
        name,
        attributes: Object.create(null) as Record<string, string>,
        children: [],
        text: "",
      };
      for (const [, key = "", double, single] of (attributes ?? "").matchAll(ATTRIBUTE)) {
        element.attributes[key] = decode(double ?? single ?? "");
      }
      current().children.push(element);
      if (!selfClosing) open.push(element);
      if (open.length > MAX_DEPTH) throw new Error("This XML is nested too deeply.");
    }
  }

  for (const [element, text] of raw) element.text = text.trim();
  const root = top.children[0];
  if (!root) throw new Error("There is no XML element in this text.");
  return root;
}

export const child = (element: XmlElement | undefined, name: string) =>
  element?.children.find((c) => c.name === name);

export const children = (element: XmlElement | undefined, name: string) =>
  element?.children.filter((c) => c.name === name) ?? [];
