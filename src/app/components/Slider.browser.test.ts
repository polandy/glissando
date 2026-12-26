import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { reactiveProps } from "../testing/reactive-props.svelte";
import Slider from "./Slider.svelte";

let destroy: (() => void) | null = null;
afterEach(() => {
  destroy?.();
  destroy = null;
});

function setUp() {
  const told: number[] = [];
  const props = reactiveProps({
    label: "Position",
    value: 10,
    max: 100,
    step: 1,
    format: (value: number) => `${value} s`,
    disabled: false,
    onChange: (value: number) => void told.push(value),
  });
  const mounted = mountWithTranslator(Slider, props);
  destroy = mounted.destroy;
  const input = mounted.target.querySelector("input");
  if (input === null) throw new Error("no slider");
  const moveTo = (value: number) => {
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    flushSync();
  };
  const tell = (event: Event) => {
    input.dispatchEvent(event);
    flushSync();
  };
  const shown = () => {
    flushSync();
    return input.getAttribute("aria-valuetext");
  };
  return { props, told, moveTo, tell, shown };
}

const letGo = () => new PointerEvent("pointerup", { bubbles: true });
const changed = () => new Event("change", { bubbles: true });

describe("Slider (docs/dev/design-concept/COMPONENTS.md)", () => {
  it("follows the thumb while held and tells its value once when let go", () => {
    const { told, moveTo, tell, shown } = setUp();

    moveTo(40);
    expect(shown()).toBe("40 s");
    expect(told).toEqual([]);
    tell(letGo());
    tell(changed());

    expect(told).toEqual([40]);
  });

  it("follows its value again after it was dragged back to its start, where no change is told", () => {
    const { props, told, moveTo, tell, shown } = setUp();

    moveTo(40);
    moveTo(10);
    tell(letGo());
    props.value = 12;

    expect(told).toEqual([10]);
    expect(shown()).toBe("12 s");
  });

  it("drops the thumb's value untold when the touch turns into a scroll", () => {
    const { told, moveTo, tell, shown } = setUp();

    moveTo(40);
    tell(new PointerEvent("pointercancel", { bubbles: true }));

    expect(shown()).toBe("10 s");
    expect(told).toEqual([]);
  });

  it("lets go of the thumb when it is turned off in mid-drag", () => {
    const { props, told, moveTo, shown } = setUp();

    moveTo(40);
    props.disabled = true;
    expect(shown()).toBe("10 s");
    props.disabled = false;

    expect(shown()).toBe("10 s");
    expect(told).toEqual([]);
  });
});
