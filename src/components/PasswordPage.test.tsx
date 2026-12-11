import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PasswordPage from "./PasswordPage";

const mocks = vi.hoisted(() => ({
  resetPassword: vi.fn(async () => true),
  updatePassword: vi.fn(async () => true),
}));

vi.mock("../lib/app/cloud", () => ({
  MIN_ACCOUNT_PASSWORD: 6,
  useCloudVault: () => ({
    status: "signedOut",
    recovery: false,
    busy: false,
    error: null,
    email: null,
    resetPassword: mocks.resetPassword,
    updatePassword: mocks.updatePassword,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.resetPassword.mockResolvedValue(true);
});

describe("PasswordPage", () => {
  it("envía el link y activa el cooldown de 60 segundos", async () => {
    const user = userEvent.setup();
    render(<PasswordPage mode="forgot" locale="en" alternateHref="/es/forgot-password" />);

    await user.type(screen.getByLabelText("Email"), "vos@ejemplo.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() => expect(mocks.resetPassword).toHaveBeenCalledWith("vos@ejemplo.com"));
    expect(await screen.findByRole("button", { name: "Retry in 60s" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/sent a reset link/i);
  });
});
