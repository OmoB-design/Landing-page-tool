// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignInForm } from "@/components/features/auth/sign-in-form";
import { sendMagicLink, signIn } from "@/lib/auth/actions";

vi.mock("@/lib/auth/actions", () => ({
  signIn: vi.fn(),
  sendMagicLink: vi.fn(),
}));

const signInMock = vi.mocked(signIn);
const magicLinkMock = vi.mocked(sendMagicLink);

beforeEach(() => {
  signInMock.mockReset();
  magicLinkMock.mockReset();
});

const passwordForm = () =>
  screen.getByRole("form", { name: "Sign in with password" });
const linkForm = () =>
  screen.getByRole("form", { name: "Email me a sign-in link" });

describe("SignInForm", () => {
  it("shows field errors in the browser and does not call the server", async () => {
    render(<SignInForm />);
    fireEvent.change(within(passwordForm()).getByLabelText("Email"), {
      target: { value: "not-an-email" },
    });
    fireEvent.click(
      within(passwordForm()).getByRole("button", { name: "Sign in" }),
    );

    expect(
      await screen.findByText("Enter a valid email address."),
    ).toBeTruthy();
    expect(screen.getByText("Enter your password.")).toBeTruthy();
    expect(
      within(passwordForm())
        .getByLabelText("Email")
        .getAttribute("aria-invalid"),
    ).toBe("true");
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("posts a valid form to the server action and shows its error", async () => {
    signInMock.mockResolvedValue({
      error: "That email and password don't match.",
      values: { email: "ada@example.com" },
    });
    render(<SignInForm />);
    fireEvent.change(within(passwordForm()).getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(within(passwordForm()).getByLabelText("Password"), {
      target: { value: "wrong-password" },
    });
    fireEvent.click(
      within(passwordForm()).getByRole("button", { name: "Sign in" }),
    );

    const alert = await within(passwordForm()).findByRole("alert");
    expect(alert.textContent).toBe("That email and password don't match.");
    await waitFor(() => expect(signInMock).toHaveBeenCalledTimes(1));
    const formData = signInMock.mock.calls[0]![1];
    expect(formData.get("email")).toBe("ada@example.com");
    expect(formData.get("password")).toBe("wrong-password");
  });

  it("turns into the link view, carrying the email over, and confirms when a link was sent", async () => {
    magicLinkMock.mockResolvedValue({
      message: "Check your email for a sign-in link.",
    });
    render(<SignInForm />);
    fireEvent.change(within(passwordForm()).getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Email me a sign-in link" }),
    );
    expect(screen.getByRole("heading", { name: "Sign in with a link" }));
    expect(
      (within(linkForm()).getByLabelText("Email") as HTMLInputElement).value,
    ).toBe("ada@example.com");
    fireEvent.click(
      within(linkForm()).getByRole("button", { name: "Email me a link" }),
    );

    const status = await within(linkForm()).findByRole("status");
    expect(status.textContent).toBe("Check your email for a sign-in link.");
    expect(magicLinkMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.getByRole("heading", { name: "Sign in to Lander" }));
  });

  it("shows and hides the password", () => {
    render(<SignInForm />);
    const field = within(passwordForm()).getByLabelText(
      "Password",
    ) as HTMLInputElement;
    expect(field.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(field.type).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(field.type).toBe("password");
  });
});
