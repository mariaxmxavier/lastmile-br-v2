import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PhoneFrame } from "./PhoneFrame";

vi.mock("next/navigation", () => ({ usePathname: () => "/missoes" }));

it("scrolls with a mouse drag and only activates a button on a tap", () => {
  const activate = vi.fn();
  const { getByRole } = render(<PhoneFrame><button onClick={activate}>Abrir</button></PhoneFrame>);
  const button = getByRole("button");
  const viewport = button.parentElement!;
  viewport.setPointerCapture = vi.fn();
  const mouse = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
  fireEvent.pointerDown(button, { ...mouse, clientY: 120 });
  fireEvent.pointerMove(button, { ...mouse, clientY: 30 });
  expect(viewport.scrollTop).toBe(90);
  fireEvent.pointerMove(button, { ...mouse, clientY: 80 });
  expect(viewport.scrollTop).toBe(40);
  fireEvent.pointerUp(button, mouse);
  fireEvent.click(button, { detail: 1 });
  expect(activate).not.toHaveBeenCalled();
  fireEvent.pointerDown(button, mouse);
  fireEvent.pointerUp(button, mouse);
  fireEvent.click(button, { detail: 1 });
  expect(activate).toHaveBeenCalledOnce();
});
