import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  within,
} from "@testing-library/react";
import female from "../public/models/female-atlas.json";
import catalog from "../public/models/catalog.json";
import { App } from "../src/main";
vi.mock("../src/Viewer", () => ({
  default: (p: any) => (
    <div
      data-testid="viewer"
      data-sex={p.catalog.sex || "male"}
      data-natural={String(p.natural)}
      data-selected={p.selected.join(",")}
      data-hidden={p.hidden.join(",")}
      data-mode={p.mode}
      data-explode={p.explode}
      data-plane={p.clip.plane}
    />
  ),
}));
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => catalog })),
  );
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function boot() {
  render(<App />);
  await screen.findByTestId("viewer");
  await screen.findByTestId("viewer");
}
async function select(text: string) {
  fireEvent.change(screen.getByLabelText("Search anatomy"), {
    target: { value: text },
  });
  await waitFor(() => expect(document.querySelector(".results")).toBeTruthy());
  const results = document.querySelector(".results") as HTMLElement;
  fireEvent.click(
    within(results).getByRole("button", { name: new RegExp("^" + text, "i") }),
  );
}
describe("Explorer DOM interactions (WebGL renderer mocked)", () => {
  it("search, multi-select, correct information, isolation, restore and clear", async () => {
    await boot();
    await select("Left femur");
    expect(screen.getByRole("heading", { name: "Left femur" })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Multi-select", exact: true }),
    );
    await select("Right femur");
    expect(screen.getByText("2 entries · 2 pieces selected")).toBeTruthy();
    const initial = screen.getByTestId("viewer").getAttribute("data-hidden");
    fireEvent.click(
      screen.getByRole("button", { name: "Isolate", exact: true }),
    );
    expect(document.querySelector(".system-footer")?.textContent).toContain(
      "2 entries visible",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Restore", exact: true }),
    );
    expect(screen.getByTestId("viewer").getAttribute("data-hidden")).toBe(
      initial,
    );
    fireEvent.click(screen.getByLabelText("Clear all selections"));
    expect(screen.getByText("0 entries · 0 pieces selected")).toBeTruthy();
  });
  it("Every Piece, slider and section settings reach renderer props", async () => {
    await boot();
    fireEvent.change(screen.getByLabelText("Exploded mode"), {
      target: { value: "piece" },
    });
    fireEvent.change(screen.getByLabelText("Explode anatomy"), {
      target: { value: "75" },
    });
    expect(screen.getByTestId("viewer").getAttribute("data-mode")).toBe(
      "piece",
    );
    expect(screen.getByTestId("viewer").getAttribute("data-explode")).toBe(
      "75",
    );
    fireEvent.click(screen.getByRole("button", { name: "View settings" }));
    fireEvent.change(screen.getByLabelText("Clipping plane"), {
      target: { value: "coronal" },
    });
    expect(screen.getByTestId("viewer").getAttribute("data-plane")).toBe(
      "coronal",
    );
  });
  it("mobile systems drawer toggles without changing selection", async () => {
    await boot();
    await select("Left femur");
    const value = screen.getByTestId("viewer").getAttribute("data-selected");
    fireEvent.click(
      screen.getByRole("button", { name: "Body systems", hidden: true }),
    );
    expect(document.querySelector(".systems")?.classList.contains("open")).toBe(
      true,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Body systems", hidden: true }),
    );
    expect(document.querySelector(".systems")?.classList.contains("open")).toBe(
      false,
    );
    expect(screen.getByTestId("viewer").getAttribute("data-selected")).toBe(
      value,
    );
  });
  it("learning quiz feedback and progress do not change explorer state", async () => {
    await boot();
    await select("Right femur");
    const selected = screen.getByTestId("viewer").getAttribute("data-selected");
    fireEvent.click(screen.getByRole("button", { name: "Learning mode" }));
    await screen.findByLabelText("Learning activity");
    fireEvent.change(screen.getByLabelText("Learning topic"), { target: { value: "Lower limb" } });
    fireEvent.change(screen.getByLabelText("Learning activity"), {
      target: { value: "quiz" },
    });
    expect(
      screen.getByRole("heading", { name: "Match the anatomical location" }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Left femur", exact: true }),
    );
    expect(screen.getByText("Correct.")).toBeTruthy();
    expect(
      JSON.parse(localStorage.getItem("human-atlas-learning-v2")!).correct,
    ).toBe(1);
    fireEvent.click(screen.getByLabelText("Close learning"));
    expect(screen.getByTestId("viewer").getAttribute("data-selected")).toBe(
      selected,
    );
  });
  it("focus and panel collapse preserve selection and restore with Escape", async () => {
    await boot(); await select("Left femur");
    const selected=screen.getByTestId("viewer").getAttribute("data-selected");
    fireEvent.click(screen.getByLabelText("Close information"));
    expect(screen.queryByLabelText("Selected structure information")).toBeNull();
    expect(screen.getByTestId("viewer").getAttribute("data-selected")).toBe(selected);
    fireEvent.click(screen.getByRole("button",{name:"Details",exact:true}));
    expect(screen.getByLabelText("Selected structure information")).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Focus mode",exact:true}));
    expect(document.querySelector("main")?.classList.contains("focus-mode")).toBe(true);
    expect(screen.queryByLabelText("Selected structure information")).toBeNull();
    fireEvent.keyDown(window,{key:"Escape"});
    expect(screen.getByLabelText("Selected structure information")).toBeTruthy();
    expect(screen.getByTestId("viewer").getAttribute("data-selected")).toBe(selected);
  });
  it("failed catalog shows actionable retry and recovers", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValue({ ok: true, json: async () => catalog });
    vi.stubGlobal("fetch", fetcher);
    render(<App />);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Retry loading" }));
    await screen.findByTestId("viewer");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

it("switches actual body catalogs, clears selection and toggles materials", async()=>{
 vi.stubGlobal("fetch",vi.fn(async(url:string)=>({ok:true,json:async()=>url.includes("female")?female:catalog})));
 await boot();await select("Left femur");
 fireEvent.change(screen.getByLabelText("Body reference"),{target:{value:"female"}});
 await waitFor(()=>expect(screen.getByTestId("viewer").getAttribute("data-sex")).toBe("female"));
 expect(screen.getByTestId("viewer").getAttribute("data-selected")).toBe("");
 expect((screen.getByRole("button",{name:"Learning mode"}) as HTMLButtonElement).disabled).toBe(false);
 fireEvent.click(screen.getByRole("button",{name:"Learning mode"}));
 await screen.findByRole("dialog",{name:"Anatomy learning module"});
 expect(screen.getByLabelText("Learning topic").textContent).toContain("Reproductive System");
 expect(screen.getByRole("list",{name:"Lesson sources"})).toBeTruthy();
 fireEvent.click(screen.getByLabelText("Close learning"));
 fireEvent.click(screen.getByRole("button",{name:"View settings"}));
 fireEvent.click(screen.getByLabelText("Natural materials"));
 expect(screen.getByTestId("viewer").getAttribute("data-natural")).toBe("false");
 fireEvent.change(screen.getByLabelText("Body reference"),{target:{value:"male"}});
 await waitFor(()=>expect(screen.getByTestId("viewer").getAttribute("data-sex")).toBe("male"));
 expect((screen.getByRole("button",{name:"Learning mode"}) as HTMLButtonElement).disabled).toBe(false);
});

it("All systems reveals internal anatomy without a skin shell hiding it", async () => {
  await boot();
  const hidden = () => screen.getByTestId("viewer").getAttribute("data-hidden")?.split(",");
  const skin = catalog.structures.filter(part => part.system === "Integumentary System").map(part => part.id);
  fireEvent.click(screen.getByRole("button", { name: "Toggle Integumentary System" }));
  expect(hidden()).not.toContain(skin[0]);
  fireEvent.click(screen.getByRole("button", { name: /All systems/ }));
  expect(hidden()).toEqual(skin);
});

it("All Systems keeps the same visible structures from 99% to 100%", async () => {
  await boot();
  fireEvent.click(screen.getByRole("button", { name: /All systems/ }));
  const slider = screen.getByRole("slider", { name: "Explode anatomy" });
  fireEvent.change(slider, { target: { value: "99" } });
  const viewer = screen.getByTestId("viewer");
  const hidden = viewer.getAttribute("data-hidden");
  expect(viewer.getAttribute("data-explode")).toBe("99");
  fireEvent.change(slider, { target: { value: "100" } });
  expect(viewer.getAttribute("data-explode")).toBe("100");
  expect(viewer.getAttribute("data-hidden")).toBe(hidden);
  expect(screen.queryByRole("navigation", { name: "Every Piece pages" })).toBeNull();
});

it("Female All systems reveals internal meshes without toggling them off on repeat", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => ({
    ok: true, json: async () => url.includes("female") ? female : catalog,
  })));
  await boot();
  fireEvent.change(screen.getByLabelText("Body reference"), { target: { value: "female" } });
  const viewer = await screen.findByTestId("viewer");
  await waitFor(() => expect(viewer.getAttribute("data-sex")).toBe("female"));
  const hidden = () => viewer.getAttribute("data-hidden")?.split(",").filter(Boolean);
  const skin = female.structures.filter(part => part.system === "Integumentary System").map(part => part.id);
  expect(hidden()!.length).toBeGreaterThan(skin.length);
  const all = screen.getByRole("button", { name: /All systems/ });
  fireEvent.click(all);
  expect(hidden()).toEqual(["hra-f-6-0"]);
  expect(viewer.getAttribute("data-explode")).toBe("0");
  expect(screen.getByLabelText("Body reference").querySelectorAll("option")).toHaveLength(2);
  const slider = screen.getByRole("slider", {name:"Explode anatomy"});
  for (const value of ["50","100"]) {
    fireEvent.change(slider,{target:{value}});
    expect(viewer.getAttribute("data-explode")).toBe(value);
    expect(hidden()).toEqual(["hra-f-6-0"]);
  }
  fireEvent.click(all);
  expect(viewer.getAttribute("data-explode")).toBe("0");
  expect(hidden()).toEqual(["hra-f-6-0"]);
  expect(screen.getByRole("button",{name:"Body surface"}).getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(screen.getByRole("button", {name:"Body surface"}));
  expect(hidden()).toEqual([]);
  fireEvent.click(all);
  expect(hidden()).toEqual(["hra-f-6-0"]);
  fireEvent.click(screen.getByRole("button", {name:"Body surface"}));
  fireEvent.click(screen.getByRole("button", {name:"Body surface"}));
  expect(hidden()).toEqual(["hra-f-6-0"]);
});
