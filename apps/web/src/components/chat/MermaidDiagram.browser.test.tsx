import { Suspense } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { MermaidDiagram } from "./MermaidDiagram";

const state = vi.hoisted(() => ({ empty: false }));

vi.mock("dompurify", async (importOriginal) => {
  const { default: createPurifier } = await importOriginal<typeof import("dompurify")>();
  return {
    default: (window: Parameters<typeof createPurifier>[0]) => {
      const purifier = createPurifier(window);
      return {
        sanitize: (svg: string, options: Parameters<typeof purifier.sanitize>[1]) =>
          state.empty ? null : purifier.sanitize(svg, options),
      };
    },
  };
});

vi.mock("pele/lazy", () => ({
  detectType: () => "flowchart",
  load: async () => {},
  mount: (
    element: HTMLElement,
    _source: string,
    options: { math?: unknown; sanitize: (svg: string) => Node },
  ) => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><text>diagram</text><image href="https://example.invalid/untrusted" /></svg>';
    element.replaceChildren(options.sanitize(svg));
    element.dataset.rendered = options.math ? "math" : "plain";
    return { destroy: () => element.replaceChildren() };
  },
}));

function setup(empty: boolean) {
  state.empty = empty;
}

describe.each(["plain", "math"])("%s diagram sanitizer", (mode) => {
  it.each([
    { empty: true, description: "leaves the container empty when sanitization fails" },
    { empty: false, description: "renders only the sanitized fragment" },
  ])("$description", async ({ empty }) => {
    setup(empty);
    await using _screen = await render(
      <Suspense fallback={null}>
        <MermaidDiagram
          source={mode === "math" ? "graph TD; A[$$x$$]" : "graph TD; A"}
          onExpand={() => {}}
        />
      </Suspense>,
    );
    const target = () =>
      document.querySelector('[data-markdown-mermaid] [data-rendered="' + mode + '"]');
    await vi.waitFor(() => expect(target()).not.toBeNull());
    expect(target()?.querySelector("image")).toBeNull();
    if (empty) {
      expect(target()?.childNodes.length).toBe(0);
    } else {
      expect(target()?.querySelector("svg text")?.textContent).toBe("diagram");
    }
  });
});
