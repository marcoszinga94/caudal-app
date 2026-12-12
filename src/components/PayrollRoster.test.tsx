import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WORKER_ADDRESS } from "../test/fixtures";
import type { Employee } from "../lib/app/roster";
import PayrollRoster from "./PayrollRoster";

vi.mock("../i18n/context", () => ({
  useI18n: () => ({ locale: "en", t: {} }),
}));

const employee: Employee = {
  id: "employee-1",
  name: "Ana",
  address: WORKER_ADDRESS,
  amountLovelace: 600_000_000,
  days: 30,
};

const csv = [
  "name,address,amount_ada,days",
  `Ana,${WORKER_ADDRESS},600,30`,
  `Juan,${WORKER_ADDRESS},450,15`,
].join("\n");

const file = (content: string): File => new File([content], "roster.csv", { type: "text/csv" });

const upload = (container: HTMLElement, content: string): void => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file(content)] } });
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PayrollRoster", () => {
  it("muestra la nómina y sus totales sin firmar nada", () => {
    render(<PayrollRoster employees={[employee]} onChange={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Payroll" })).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getAllByText(/600\.00 ADA/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Local roster only/i)).toBeInTheDocument();
  });

  it("previsualiza un CSV e importa solo las filas válidas", async () => {
    const onChange = vi.fn();
    const { container } = render(<PayrollRoster employees={[]} onChange={onChange} />);

    upload(container, csv);

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Preview" })).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /import 1 employee/i })).toBeInTheDocument();
    expect(screen.getByText(/address is repeated/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /import 1 employee/i }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toHaveLength(1);
    expect(onChange.mock.calls[0][0][0]).toMatchObject({ name: "Ana" });
  });

  it("pega datos desde Excel o Sheets y los importa", async () => {
    const onChange = vi.fn();
    render(<PayrollRoster employees={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Paste data" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Paste data" }), {
      target: {
        value: `Ana\t${WORKER_ADDRESS}\t600\t30`,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Preview" })).toBeInTheDocument(),
    );
    expect(screen.getByText(/No header detected/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /import 1 employee/i }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0][0]).toMatchObject({ name: "Ana" });
  });

  it("reemplaza la nómina cuando se elige ese modo", async () => {
    const onChange = vi.fn();
    const { container } = render(<PayrollRoster employees={[employee]} onChange={onChange} />);

    upload(container, `name,address,amount_ada,days\nJuan,${WORKER_ADDRESS},450,15`);
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Preview" })).toBeInTheDocument(),
    );
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "replace" } });
    fireEvent.click(screen.getByRole("button", { name: /import 1 employee/i }));

    expect(onChange.mock.calls[0][0]).toHaveLength(1);
    expect(onChange.mock.calls[0][0][0]).toMatchObject({ name: "Juan" });
  });

  it("quita un empleado de la lista", () => {
    const onChange = vi.fn();
    render(<PayrollRoster employees={[employee]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /remove ana from the payroll/i }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("muestra el error de un archivo inválido", async () => {
    const { container } = render(<PayrollRoster employees={[]} onChange={vi.fn()} />);
    upload(container, "name\nAna");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/name and address/i));
  });
});
