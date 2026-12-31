import { act, renderHook } from "@testing-library/react";
import { leaveWith, useFirst } from "../useFirst";

const open = async (first: object | null, load: () => unknown, page = 1) => {
  const hook = renderHook(({ page }) => useFirst(first, load, [page]), { initialProps: { page } });
  await act(async () => undefined);
  return hook;
};

describe("useFirst", () => {
  it("doesn't ask again for what came with the page, only for the next page", async () => {
    const load = jest.fn();
    const first = {};
    const { result, rerender } = await open(first, load);
    expect(result.current).toBe(first);
    expect(load).not.toHaveBeenCalled();
    await act(async () => rerender({ page: 2 }));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("asks when nothing came with the page", async () => {
    const load = jest.fn();
    const { result } = await open(null, load);
    expect(result.current).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("asks again when Back hands it the same data", async () => {
    const first = {};
    (await open(first, jest.fn())).unmount();
    const load = jest.fn();
    const { result } = await open(first, load);
    expect(result.current).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("waits for the save sent on leaving the last screen, even one that fails, then asks", async () => {
    let fail = (_: Error) => undefined as void;
    leaveWith(new Promise((_, reject) => (fail = reject)));
    const load = jest.fn();
    const { result } = await open({}, load);
    expect(result.current).toBeNull();
    expect(load).not.toHaveBeenCalled();
    await act(async () => fail(new Error("offline")));
    expect(load).toHaveBeenCalledTimes(1);

    // The page may have been asked for just before that save.
    const soon = jest.fn();
    await open({}, soon);
    expect(soon).toHaveBeenCalledTimes(1);

    const now = performance.now();
    const clock = jest.spyOn(performance, "now").mockReturnValue(now + 60_000);
    const later = jest.fn();
    await open({}, later);
    expect(later).not.toHaveBeenCalled();
    clock.mockRestore();
  });
});
