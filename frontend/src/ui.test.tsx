// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { Evidence, ModeSelect, TraceList } from "./shared";
import { Reply } from "./Chat";
import { ms, keys, type Passage, type Answer } from "./api";
afterEach(cleanup);
const hit = {
  id: "abc",
  doc: "1",
  name: "Handbook.md",
  number: 1,
  body: "24 days of annual leave",
  page: 2,
  part: 0,
  embedding: "local",
  rrf: 0.03,
  score: 0.1,
} as Passage;
describe("workspace", () => {
  it("shows all five retrieval choices", () => {
    const change = vi.fn();
    render(<ModeSelect value="hybrid" onChange={change} />);
    expect(screen.getAllByRole("option")).toHaveLength(keys.length);
    fireEvent.change(screen.getByLabelText("Retrieval mode"), {
      target: { value: "sparse" },
    });
    expect(change).toHaveBeenCalledWith("sparse");
  });
  it("opens and closes cited evidence", () => {
    render(<Evidence hit={hit} />);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("dialog").textContent).toContain("24 days");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("renders workflow timing", () => {
    render(
      <TraceList
        steps={[
          { node: "grade", detail: "Evidence accepted", ms: 1400, attempt: 1 },
        ]}
      />,
    );
    expect(screen.getByText("1.40 s")).toBeTruthy();
    expect(ms(undefined)).toBe("—");
  });
  it("renders Markdown without remote images or scripts", () => {
    const answer = {
      answer:
        "**Evidence** ![x](https://example.org/leak) <script>evil()</script>",
      trace: [],
      citations: [hit],
      ms: 100,
      tokens: 2,
    } as unknown as Answer;
    const copy = vi.fn(),
      again = vi.fn();
    const { container } = render(
      <Reply answer={answer} copy={copy} again={again} />,
    );
    expect(container.querySelector(".prose strong")?.textContent).toBe(
      "Evidence",
    );
    expect(container.querySelector(".prose img,script")).toBeNull();
    fireEvent.click(screen.getByTitle("Copy response"));
    fireEvent.click(screen.getByTitle("Regenerate"));
    expect(copy).toHaveBeenCalledOnce();
    expect(again).toHaveBeenCalledOnce();
  });
});
