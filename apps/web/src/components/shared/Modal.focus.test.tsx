import { afterEach, describe, expect, test } from "bun:test";
import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "./ConfirmDialog";
import { DropdownMenu } from "./DropdownMenu";
import { Modal } from "./Modal";

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});

const focused = () => document.activeElement?.textContent || document.activeElement?.getAttribute("aria-label");
const escape = () => fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });

function Form({ strict = false }: { strict?: boolean }) {
  const [open, setOpen] = useState(false);
  const body = (
    <main id="main-content">
      <button onClick={() => setOpen(true)}>Open</button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Goal">
        <input aria-label="Goal" autoFocus />
        <button onClick={() => setOpen(false)}>Save</button>
        <button disabled>Not yet</button>
      </Modal>
    </main>
  );
  return strict ? <StrictMode>{body}</StrictMode> : body;
}

describe("Modal focus", () => {
  test("an autoFocus field gets focus, not the dialog box", async () => {
    render(<Form />);
    await userEvent.click(screen.getByText("Open"));
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
  });

  test("focus moves to the dialog when nothing in it asks for focus", async () => {
    render(<Modal isOpen onClose={() => {}} title="Plain"><p>Text</p></Modal>);
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });

  test("Tab and Shift+Tab stay inside, skipping a disabled last button", async () => {
    render(<Form />);
    await userEvent.click(screen.getByText("Open"));
    const dialog = screen.getByRole("dialog");

    for (let i = 0; i < 5; i++) {
      await userEvent.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    dialog.focus();
    await userEvent.tab({ shift: true });
    expect(focused()).toBe("Save");
  });

  test("Tab comes back in when focus was lost to the page", async () => {
    render(<Form />);
    await userEvent.click(screen.getByText("Open"));
    act(() => (document.activeElement as HTMLElement).blur());
    await userEvent.tab();
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
  });

  for (const strict of [false, true]) {
    test(`Escape closes and returns focus to the opener${strict ? " (StrictMode)" : ""}`, async () => {
      render(<Form strict={strict} />);
      await userEvent.click(screen.getByText("Open"));
      expect(document.activeElement).toBe(screen.getByRole("textbox"));
      escape();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(focused()).toBe("Open");
    });
  }

  test("returns to the menu trigger when a menu item opened it", async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <DropdownMenu trigger="More" items={[{ label: "Edit", onClick: () => setOpen(true) }]} />
          <Modal isOpen={open} onClose={() => setOpen(false)} title="Edit deck"><p>Form</p></Modal>
        </>
      );
    }
    render(<Page />);
    await userEvent.click(screen.getByText("More"));
    await userEvent.click(screen.getByText("Edit"));
    escape();
    expect(focused()).toBe("More");
  });

  test("goes to the page content when the opener is gone", async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      const [gone, setGone] = useState(false);
      return (
        <main id="main-content">
          {!gone && <button onClick={() => setOpen(true)}>Delete card</button>}
          <ConfirmDialog
            isOpen={open}
            onClose={() => setOpen(false)}
            onConfirm={() => { setGone(true); setOpen(false); }}
            title="Delete?"
            message="Sure?"
            confirmLabel="Yes"
          />
        </main>
      );
    }
    render(<Page />);
    await userEvent.click(screen.getByText("Delete card"));
    await userEvent.click(screen.getByText("Yes"));
    expect(document.activeElement).toBe(document.getElementById("main-content"));
  });
});

describe("a confirmation over a form", () => {
  function Stacked() {
    const [open, setOpen] = useState(false);
    const [asking, setAsking] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Add</button>
        <Modal isOpen={open} onClose={() => setAsking(true)} title="New card"><textarea aria-label="Front" autoFocus /></Modal>
        <ConfirmDialog
          isOpen={asking}
          onClose={() => setAsking(false)}
          onConfirm={() => { setAsking(false); setOpen(false); }}
          title="Discard?"
          message="You will lose it."
          confirmLabel="Discard"
          cancelLabel="Keep"
        />
      </>
    );
  }

  test("Escape answers only the top dialog and focus goes back to the field", async () => {
    render(<Stacked />);
    await userEvent.click(screen.getByText("Add"));
    escape();
    expect(screen.getAllByRole("dialog")).toHaveLength(2);
    escape();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
  });

  test("closing both at once returns to the first opener and unlocks the page", async () => {
    render(<Stacked />);
    await userEvent.click(screen.getByText("Add"));
    expect(document.body.style.overflow).toBe("hidden");
    escape();
    await userEvent.click(screen.getByText("Discard"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe("Add");
    expect(document.body.style.overflow).toBe("");
  });

  test("the message is read with the title", async () => {
    render(<Stacked />);
    await userEvent.click(screen.getByText("Add"));
    escape();
    const confirm = screen.getAllByRole("dialog")[1]!;
    expect(document.getElementById(confirm.getAttribute("aria-describedby")!)?.textContent).toBe("You will lose it.");
  });
});
