import { describe, expect, it } from "vitest";
import { readXml } from "./xml";

describe("readXml", () => {
  it("reads elements, attributes, text and entities, skipping the declaration and comments", () => {
    const root = readXml(`<?xml version="1.0" encoding="UTF-8"?>
<!-- a comment -->
<Items active='1'>
  <Slot name="Prospero&apos;s Coin 1" itemId="0"/>
  <Item id="3">Rarity: RARE &amp; &lt;b&gt; &#65;&#x42;</Item>
</Items>`);

    expect(root.name).toBe("Items");
    expect(root.attributes).toEqual({ active: "1" });
    expect(root.children.map((c) => c.name)).toEqual(["Slot", "Item"]);
    expect(root.children[0]?.attributes.name).toBe("Prospero's Coin 1");
    expect(root.children[1]?.text).toBe("Rarity: RARE & <b> AB");
  });

  it("tolerates a stray < and a close tag that does not match", () => {
    const root = readXml("<A><B>1 < 2</C></B><D/></A>");

    expect(root.children.map((c) => c.name)).toEqual(["B", "D"]);
    expect(root.children[0]?.text).toBe("1 < 2");
  });

  it("reads CDATA as text", () => {
    expect(readXml("<A><![CDATA[a < b & c]]></A>").text).toBe("a < b & c");
  });

  it("does not let Object.prototype names through as entities or attributes", () => {
    const root = readXml('<A __proto__="x" constructor="y">&constructor; &toString;</A>');

    expect(root.text).toBe("&constructor; &toString;");
    expect(Object.keys(root.attributes)).toEqual(["__proto__", "constructor"]);
    expect(root.attributes.constructor).toBe("y");
  });

  it("refuses nesting far deeper than any build file", () => {
    expect(() => readXml("<a>".repeat(1000))).toThrow("nested too deeply");
  });

  it.each([
    ["unterminated CDATA", "<![CDATA[".repeat(40_000)],
    ["unterminated comments", "<!--".repeat(80_000)],
    ["unterminated declarations", "<?".repeat(150_000)],
    ["unterminated doctypes", "<!".repeat(150_000)],
    ["unclosed attribute lists", '<a x="1" '.repeat(35_000)],
  ])("reads %s of a few hundred KB quickly", (_name, input) => {
    const start = performance.now();
    try {
      readXml(`<A>${input}</A>`);
    } catch {
      // Refusing is fine; hanging is not.
    }
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("throws when there is no element", () => {
    expect(() => readXml("just text")).toThrow("no XML element");
  });
});
