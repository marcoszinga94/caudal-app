import { describe, expect, it } from "vitest";

import { CONTACTS_KEY, contactName, listContacts, removeContact, saveContact } from "./contacts";

const ADDRESS =
  "addr_test1qrss5g6er22macl2wqprnc3an69p9q8dgmdfhqdh3mglq3ggkrmsdcehk5py79tm48hm3ggjw97nj76y9yerr6lyf0nsmvzwq5";
const OTHER_ADDRESS =
  "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33";

describe("contacts", () => {
  it("arranca vacío y persiste un contacto normalizado", () => {
    expect(listContacts()).toEqual([]);

    const contacts = saveContact({
      firstName: " Ana ",
      lastName: " Pérez ",
      account: " Cuenta corriente 123 ",
      address: ` ${ADDRESS} `,
    });

    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({
      firstName: "Ana",
      lastName: "Pérez",
      account: "Cuenta corriente 123",
      address: ADDRESS,
    });
    expect(contacts[0].id).toBeTruthy();
    expect(listContacts()).toEqual(contacts);
  });

  it("actualiza un contacto existente sin duplicarlo", () => {
    const [created] = saveContact({
      firstName: "Ana",
      lastName: "Pérez",
      account: "Nómina",
      address: ADDRESS,
    });

    const contacts = saveContact({
      id: created.id,
      firstName: "Ana",
      lastName: "Gómez",
      account: "Proveedores",
      address: OTHER_ADDRESS,
    });

    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({
      id: created.id,
      lastName: "Gómez",
      account: "Proveedores",
      address: OTHER_ADDRESS,
    });
  });

  it("no guarda contactos sin nombre, apellido o dirección", () => {
    expect(saveContact({ firstName: "", lastName: "Pérez", address: ADDRESS })).toEqual([]);
    expect(saveContact({ firstName: "Ana", lastName: "", address: ADDRESS })).toEqual([]);
    expect(saveContact({ firstName: "Ana", lastName: "Pérez", address: "  " })).toEqual([]);
  });

  it("elimina un contacto por id", () => {
    const [created] = saveContact({
      firstName: "Ana",
      lastName: "Pérez",
      account: "",
      address: ADDRESS,
    });

    expect(removeContact(created.id)).toEqual([]);
    expect(listContacts()).toEqual([]);
  });

  it("ignora storage corrupto y entradas inválidas", () => {
    window.localStorage.setItem(CONTACTS_KEY, "no-es-json");
    expect(listContacts()).toEqual([]);

    window.localStorage.setItem(
      CONTACTS_KEY,
      JSON.stringify([
        { id: "ok", firstName: "Ana", lastName: "Pérez", account: "", address: ADDRESS },
        { id: 1, firstName: "Rota" },
      ]),
    );
    expect(listContacts().map((contact) => contact.id)).toEqual(["ok"]);
  });

  it("arma el nombre visible con fallback a cuenta y dirección", () => {
    expect(
      contactName({ id: "1", firstName: "Ana", lastName: "Pérez", account: "", address: ADDRESS }),
    ).toBe("Ana Pérez");
    expect(
      contactName({
        id: "2",
        firstName: "",
        lastName: "",
        account: "Proveedores",
        address: ADDRESS,
      }),
    ).toBe("Proveedores");
  });
});
