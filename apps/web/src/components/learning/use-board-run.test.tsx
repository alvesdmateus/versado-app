import { afterEach, describe, expect, mock, test } from "bun:test";
import { act, cleanup, renderHook } from "@testing-library/react";
import { setMotionPreference } from "@/lib/motion";
import { useBoardRun } from "./use-board-run";

const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

afterEach(cleanup);

describe("useBoardRun", () => {
  test("gives the result once, when the board has finished", async () => {
    const onEnd = mock(() => {});
    const { result } = renderHook(() => useBoardRun());
    act(() => result.current.start(40, onEnd));
    expect(result.current.running).toBe(true);
    expect(onEnd).not.toHaveBeenCalled();
    await wait(120);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(result.current.running).toBe(false);
  });

  test("switching movement off midway gives the result at once, and only once", async () => {
    const onEnd = mock(() => {});
    const { result } = renderHook(() => useBoardRun());
    act(() => result.current.start(60, onEnd));
    act(() => setMotionPreference("still"));
    expect(result.current.running).toBe(false);
    await wait(120);
    expect(onEnd).toHaveBeenCalledTimes(1);
    act(() => setMotionPreference("system"));
  });

  test("leaving the screen drops a result still waiting", async () => {
    const onEnd = mock(() => {});
    const { result, unmount } = renderHook(() => useBoardRun());
    act(() => result.current.start(40, onEnd));
    unmount();
    await wait(120);
    expect(onEnd).not.toHaveBeenCalled();
  });

  test("a new answer replaces the one before it, and cancel drops it", async () => {
    const first = mock(() => {}), second = mock(() => {}), third = mock(() => {});
    const { result } = renderHook(() => useBoardRun());
    act(() => result.current.start(40, first));
    act(() => result.current.start(40, second));
    await wait(120);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    act(() => result.current.start(40, third));
    act(() => result.current.cancel());
    await wait(120);
    expect(third).not.toHaveBeenCalled();
    expect(result.current.running).toBe(false);
  });
});
