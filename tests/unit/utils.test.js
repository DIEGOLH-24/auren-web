import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { escapeHTML, initials } from "../../js/modules/utils.js";

describe("escapeHTML", () => {
  test("neutralizes HTML so user input can't inject markup (XSS)", () => {
    assert.equal(
      escapeHTML(`<img src=x onerror="alert('x')">`),
      "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;"
    );
  });

  test("escapes the ampersand first so entities are not double-broken", () => {
    assert.equal(escapeHTML("Tom & Jerry <3"), "Tom &amp; Jerry &lt;3");
  });

  test("handles non-string values", () => {
    assert.equal(escapeHTML(42), "42");
    assert.equal(escapeHTML(), "");
  });
});

describe("initials", () => {
  test("takes up to two initials in uppercase", () => {
    assert.equal(initials("Carlos M."), "CM");
    assert.equal(initials("ana maría lópez"), "AM");
    assert.equal(initials("  Laura  "), "L");
    assert.equal(initials(""), "");
  });
});
