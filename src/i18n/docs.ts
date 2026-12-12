import type { Locale } from "./index";

export type DocsLinkKey =
  | "app"
  | "home"
  | "repo"
  | "monorepo"
  | "verification"
  | "changelog"
  | "passport"
  | "passportDoc"
  | "faucet"
  | "lace"
  | "eternl";

export type DocsBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "steps"; items: Array<{ title: string; body: string }> }
  | { kind: "cards"; items: Array<{ title: string; body: string }> }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "faq"; items: Array<{ question: string; answer: string }> }
  | { kind: "note"; tone: "info" | "warn"; title?: string; text: string }
  | { kind: "links"; items: Array<{ label: string; body: string; hrefKey: DocsLinkKey }> };

export interface DocsSection {
  id: string;
  title: string;
  blocks: DocsBlock[];
}

export interface DocsCopy {
  meta: { title: string; description: string };
  header: { eyebrow: string; title: string; body: string; badge: string; updated: string };
  toc: { label: string; mobile: string };
  sections: DocsSection[];
  nav: { docs: string };
  footer: { note: string; back: string };
}

const en: DocsCopy = {
  meta: {
    title: "Caudal · documentation",
    description:
      "Guide to Caudal on Cardano Preprod: demo for judges, roles, streams, security, architecture and troubleshooting.",
  },
  header: {
    eyebrow: "Documentation",
    title: "Everything you need to understand and try Caudal",
    body: "A guide for judges, clients and anyone who wants to run the demo: how the protocol works, what each role can do, which guarantees the contract enforces and where the limits are.",
    badge: "Preprod demo",
    updated: "Updated December 2026 · post-audit",
  },
  toc: { label: "On this page", mobile: "Open index" },
  nav: { docs: "Docs" },
  footer: {
    note: "Caudal · per-second payments on Cardano Preprod. This demo does not handle real funds.",
    back: "Back to the landing page",
  },
  sections: [
    {
      id: "overview",
      title: "What is Caudal",
      blocks: [
        {
          kind: "p",
          text: "Caudal turns a salary into a stream: the company locks the full amount once and the money unlocks second by second. The employee claims whenever they choose, without waiting for payday and without asking anyone for permission.",
        },
        {
          kind: "cards",
          items: [
            {
              title: "Paid by the second",
              body: "The contract calculates the amount accrued up to the moment of the claim. Time does the work; no signature is needed for the balance to grow.",
            },
            {
              title: "The script holds the money",
              body: "The amount leaves the company's wallet and stays locked in a Cardano script. It is not held by Caudal or by an intermediary account.",
            },
            {
              title: "Claim when you want",
              body: "The employee withdraws the available balance and the stream keeps running with the rest. Claiming has no fee.",
            },
            {
              title: "Cancel without losing what is earned",
              body: "If the company cancels, the employee keeps everything accrued and the remainder returns as change.",
            },
          ],
        },
        {
          kind: "note",
          tone: "warn",
          title: "Demo environment",
          text: "Everything here runs on Cardano Preprod with test ADA (tADA). Never use a mainnet seed phrase or a wallet with real funds in this app.",
        },
      ],
    },
    {
      id: "demo",
      title: "Five-minute demo",
      blocks: [
        {
          kind: "p",
          text: "The fastest way to evaluate the project is to run one complete cycle: open a stream as the company, claim as the employee, cancel as the company and review the admin panel.",
        },
        {
          kind: "steps",
          items: [
            {
              title: "Sign in",
              body: "Open the app with Lace or Eternl on Preprod, or add a test account from a seed phrase in the browser. The wallet is the identity: there is no user or password.",
            },
            {
              title: "Open a stream as the company",
              body: "Choose the Company tab, enter an employee address, 600 ADA and 30 days. Confirm the 4.50 ADA opening fee and sign in the wallet.",
            },
            {
              title: "Claim as the employee",
              body: "Switch to the employee wallet or account, wait a few seconds and claim the accrued balance. The rest of the stream keeps running.",
            },
            {
              title: "Cancel as the company",
              body: "Return to the company wallet and cancel. The employee already claimed what was earned and the remainder goes back to the company.",
            },
            {
              title: "Review the admin panel",
              body: "With a wallet listed as admin, the app shows only the protocol dashboard: companies, employees, active streams, activity and protocol pause.",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          title: "No tADA?",
          text: "Request test ADA from the Cardano Preprod faucet, then reload the app. The wallet needs enough to cover the amount, the fee and collateral.",
        },
        {
          kind: "list",
          items: [
            "Local test accounts live only in the browser tab and disappear when it closes; seeds are never persisted to localStorage.",
            "The admin role is exclusive: an admin wallet does not see the company or employee views.",
            "On first use, every non-admin wallet chooses “To pay” or “To collect”; only that panel is shown.",
            "The protocol pause is changed from the project CLI. It stops new streams but never blocks claims or cancellations.",
          ],
        },
      ],
    },
    {
      id: "passport",
      title: "Payroll Passport",
      blocks: [
        {
          kind: "p",
          text: "The Payroll Passport turns an employee's on-chain payroll into a signed proof of income. The wallet signs a canonical JSON with CIP-30 signData; the public verifier checks the signature and recomputes the metrics from Cardano. No backend and no funds move.",
        },
        {
          kind: "steps",
          items: [
            {
              title: "Generate it",
              body: "As an employee, open the app and find the Payroll Passport card. Review earned, settled and claimable amounts, choose private mode if you only want totals, and sign.",
            },
            {
              title: "Share the JSON",
              body: "Copy or download the signed envelope. It contains the metrics, the protocol binding, a snapshot timestamp and the source transactions.",
            },
            {
              title: "Verify it",
              body: "Open /passport, paste the JSON and run the verifier. It shows the signature, the network/script/policy binding and whether the on-chain recomputation matches.",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          title: "What it proves",
          text: "A valid passport proves that the wallet signed the statement and that the stated metrics match the Caudal script at the signed snapshot. It is an attestation, not an audit: read the privacy note before sharing it.",
        },
        {
          kind: "links",
          items: [
            {
              label: "Open the verifier",
              body: "Paste a signed passport and recompute it against Cardano Preprod.",
              hrefKey: "passport",
            },
            {
              label: "Passport specification",
              body: "Payload schema, canonicalization, verification layers and limits.",
              hrefKey: "passportDoc",
            },
          ],
        },
      ],
    },
    {
      id: "roles",
      title: "Roles and permissions",
      blocks: [
        {
          kind: "p",
          text: "There is no registration or identity backend. Each wallet chooses its use (pay or collect) on first entry; the admin role comes from configuration.",
        },
        {
          kind: "table",
          head: ["Role", "Who sees it", "What they can do"],
          rows: [
            [
              "Company",
              "Wallet that chose “To pay”",
              "Open streams, cancel them and review their own streams",
            ],
            [
              "Employee",
              "Wallet that chose “To collect”",
              "See accrued balance and claim it when the minimum is reached",
            ],
            [
              "Admin",
              "Wallet included in PUBLIC_ADMIN_ADDRESSES",
              "See the full protocol, pause state, activity and CSV exports",
            ],
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "On first use, each non-admin wallet chooses its use: pay (company) or collect (employee). The app shows only that panel. The admin role comes from configuration; a company panel does not claim and an employee panel does not cancel.",
        },
      ],
    },
    {
      id: "company",
      title: "Company: opening a stream",
      blocks: [
        {
          kind: "p",
          text: "Opening a stream is a single transaction: it mints a receipt NFT tied to a one-shot seed, locks the amount in the payment script and pays the opening fee to the treasury.",
        },
        {
          kind: "steps",
          items: [
            {
              title: "Enter the employee address",
              body: "It must be a Preprod address (addr_test1…). Caudal validates it before building the transaction.",
            },
            {
              title: "Choose amount and duration",
              body: "Minimum 10 ADA, maximum 1,000,000,000 ADA; duration between 1 and 365 days.",
            },
            {
              title: "Review the opening fee",
              body: "0.75 % of the amount, with a minimum of 1.50 ADA. For small amounts the app shows “no fee”. The company pays the amount plus the fee.",
            },
            {
              title: "Sign and send",
              body: "The wallet signs. When the transaction confirms, the stream appears with its progress and remaining time.",
            },
          ],
        },
        {
          kind: "p",
          text: "Cancelling is available from the stream card. Only the company can sign it: the employee receives what has accrued up to that second and the rest returns to the company as change. No open state is left behind.",
        },
      ],
    },
    {
      id: "worker",
      title: "Employee: claiming",
      blocks: [
        {
          kind: "p",
          text: "The employee view shows the available balance, which is the accrued amount minus what was already claimed, and a claim button.",
        },
        {
          kind: "list",
          items: [
            "The claim button is enabled with at least 1.50 ADA available. The protocol pause does not block claims.",
            "Claims have no fee: the employee receives 100 % of the accrued amount.",
            "If the balance is below the minimum, the card shows how much is missing.",
            "When the stream ends, the button becomes “Claim and close”: it pays everything and burns the receipt without depending on the company.",
            "If the final remainder is below the minimum output, the employee's wallet covers the difference and recovers it in the same payment.",
          ],
        },
      ],
    },
    {
      id: "admin",
      title: "Admin: protocol oversight",
      blocks: [
        {
          kind: "p",
          text: "The admin dashboard is read-only over the chain state and adds operational tools for the demo. It shows only this view: company and employee panels are hidden.",
        },
        {
          kind: "cards",
          items: [
            {
              title: "Protocol summary",
              body: "Companies, employees, active streams, pause state, locked funds, claimable now, claimed and creation fees.",
            },
            {
              title: "Companies and employees",
              body: "One card per company with its streams, employees, locked amount, claimed amount and date range. The employee table can be expanded per company.",
            },
            {
              title: "On-chain activity",
              body: "History of the script address with date, action (open, claim, close), company, employee, amounts, fee and a Cardanoscan link. Loaded in pages of 25.",
            },
            {
              title: "Aliases and CSV",
              body: "Aliases are stored in the browser's localStorage and never shared between admins. Companies, employees and activity can be exported to CSV.",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "Protocol pause is applied from the project CLI with the Settings script, so it cannot be changed from the web app by mistake.",
        },
      ],
    },
    {
      id: "cloud",
      title: "Cloud accounts (optional)",
      blocks: [
        {
          kind: "p",
          text: "Cloud accounts add an email sign-in on top of the wallet. They are optional: the demo works entirely with CIP-30 wallets or local test accounts.",
        },
        {
          kind: "list",
          items: [
            "Sign in with email and password, create an account or request an email link.",
            "Forgot your password? The app sends a recovery link and lets you set a new password.",
            "The first time, a vault passphrase is created (minimum 12 characters). It is different from the account password and it unlocks the encrypted accounts.",
            "The server stores only ciphertext. The passphrase never leaves the browser and cannot be recovered if it is lost.",
            "If the vault does not exist in the project, the app hides the cloud panel instead of failing.",
          ],
        },
        {
          kind: "note",
          tone: "warn",
          text: "Cloud accounts are useful to switch between demo roles from one browser, but they still operate on Preprod. Do not store real seed phrases.",
        },
      ],
    },
    {
      id: "security",
      title: "Security and guarantees",
      blocks: [
        {
          kind: "p",
          text: "The interface is a convenience layer. The guarantees live in the Aiken validators and in the tests that exercise them.",
        },
        {
          kind: "cards",
          items: [
            {
              title: "It never overpays",
              body: "Only the amount accrued up to the start of the transaction validity can be withdrawn. The contract does not trust the local clock.",
            },
            {
              title: "It never pays twice",
              body: "Every claim updates the stream state. The validator requires the withdrawn amount to only increase and the remainder to stay locked.",
            },
            {
              title: "The pause stops new streams",
              body: "The mint policy reads Settings: while paused, no new stream opens. Claims and final closures keep working.",
            },
            {
              title: "Wallet-signed writes",
              body: "Every write is built in the browser and signed by the user's wallet. There is no custodial key and no server-side signer.",
            },
            {
              title: "Restricted network access",
              body: "Reads go through a same-origin Koios proxy with an allowlist, method restrictions and rate limiting. A strict CSP covers scripts, styles and connections.",
            },
            {
              title: "Ephemeral test identities",
              body: "Local accounts stay only in sessionStorage and disappear when the tab closes; the app also clears old seeds from localStorage.",
            },
          ],
        },
        {
          kind: "note",
          tone: "warn",
          title: "Before mainnet",
          text: "The project is a hackathon MVP. Moving to mainnet requires deploying Settings on the target network and completing an external audit; mainnet is intentionally inactive.",
        },
      ],
    },
    {
      id: "architecture",
      title: "Architecture",
      blocks: [
        {
          kind: "p",
          text: "Caudal is a static Astro + React app that talks directly to Cardano Preprod. There is no business backend: the only server-side endpoint is the Koios proxy.",
        },
        {
          kind: "table",
          head: ["Layer", "Technology", "Responsibility"],
          rows: [
            [
              "Interface",
              "Astro + React + Tailwind",
              "Landing, app shell, roles, forms and admin panel",
            ],
            ["Wallet", "Mesh SDK + CIP-30", "Build transactions and request signatures"],
            [
              "Reads",
              "Koios through a same-origin proxy",
              "UTxOs, datums, protocol pause and activity",
            ],
            ["Contract", "Aiken", "Stream script, Settings pause and treasury fee"],
            ["Cloud", "Supabase (optional)", "Email auth and encrypted vault accounts"],
          ],
        },
        {
          kind: "p",
          text: "Stream state lives in datums on the chain. The app derives balances from those datums and from the transaction history, so two browsers see the same state without a shared database.",
        },
      ],
    },
    {
      id: "status",
      title: "Project status and limits",
      blocks: [
        {
          kind: "list",
          items: [
            "Demo and MVP on Cardano Preprod; mainnet is not active.",
            "This build includes the audit fixes: the pause stops new streams only, ClaimFinal closes without the company and receipt NFTs are unique.",
            "The security review in the repository is internal and static; it is not an external audit.",
            "Shared aliases require running the Supabase migration; the button hides itself when the table is not available.",
            "Aliases are local to each browser and are not synced between admins.",
            "CSV exports are generated in the browser from the loaded state.",
            "With many streams or accounts the dashboard can grow and require scrolling.",
            "If the final remainder is below the minimum output, “Claim and close” uses the employee's wallet to cover it and recovers it in the same payment.",
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "The project is prepared for a controlled mainnet migration, but it stays on Preprod until the contract deployment and the external audit are complete.",
        },
      ],
    },
    {
      id: "faq",
      title: "FAQ and troubleshooting",
      blocks: [
        {
          kind: "faq",
          items: [
            {
              question: "The app says my wallet is on mainnet",
              answer:
                "Switch Lace or Eternl to Preprod and reload the page. The app rejects mainnet wallets on purpose.",
            },
            {
              question: "No wallet is detected",
              answer:
                "Install Lace or Eternl, enable it for this site and reload. You can also use a local test account from a seed phrase.",
            },
            {
              question: "The wallet has no tADA",
              answer:
                "Request test ADA from the Cardano Preprod faucet. The wallet also needs extra tADA for the fee and collateral.",
            },
            {
              question: "Is payroll private?",
              answer:
                "No. Amounts, dates and wallet addresses are public on Cardano. Caudal does not provide payroll privacy; local aliases do not hide on-chain links.",
            },
            {
              question: "I cannot claim",
              answer:
                "Check that at least 1.50 ADA has accrued. If the stream already ended, use “Claim and close”. The protocol pause does not block claims; the card shows which condition is missing.",
            },
            {
              question: "I forgot the vault passphrase",
              answer:
                "It cannot be recovered: only ciphertext is stored and the passphrase never leaves the browser. You can remove the cloud accounts and start again.",
            },
            {
              question: "A transaction was rejected",
              answer:
                "Reload and retry. It is usually a spent UTxO or a stale protocol state. If it persists, check the technical detail shown under the error.",
            },
            {
              question: "The network service is saturated",
              answer: "The Koios proxy applies rate limits. Wait a few seconds and retry.",
            },
            {
              question: "Can the company take back the money at any time?",
              answer:
                "Cancelling returns only the amount that has not accrued. Everything earned up to that second belongs to the employee.",
            },
            {
              question: "Is there a fee to claim?",
              answer:
                "No. The 0.75 % fee is charged only when the stream is opened, with a 1.50 ADA minimum.",
            },
            {
              question: "Where is the code?",
              answer:
                "The repository is public. See the resources below for the app, the landing and the source code.",
            },
          ],
        },
      ],
    },
    {
      id: "links",
      title: "Resources",
      blocks: [
        {
          kind: "links",
          items: [
            {
              label: "Open the app",
              body: "Sign in with a Preprod wallet and run the demo.",
              hrefKey: "app",
            },
            {
              label: "Landing page",
              body: "The product story, three-step flow and security summary.",
              hrefKey: "home",
            },
            {
              label: "App and stream contract",
              body: "The deployed frontend, the stream validators, the blueprint and the tests.",
              hrefKey: "repo",
            },
            {
              label: "cardano-init scaffold",
              body: "ContractsLibrary, devnet and the original monorepo scaffold. The stream validator lives in the app repo.",
              hrefKey: "monorepo",
            },
            {
              label: "Reproducible verification",
              body: "Typecheck, unit tests, build, E2E and Aiken results with the exact commands.",
              hrefKey: "verification",
            },
            {
              label: "Post-audit changelog",
              body: "Pause, ClaimFinal, NFT seed, sessions and delivery changes.",
              hrefKey: "changelog",
            },
            {
              label: "Preprod faucet",
              body: "Get test ADA to open streams and pay fees.",
              hrefKey: "faucet",
            },
            {
              label: "Lace wallet",
              body: "Browser wallet with CIP-30 support on Preprod.",
              hrefKey: "lace",
            },
            {
              label: "Eternl wallet",
              body: "Alternative CIP-30 wallet for the demo.",
              hrefKey: "eternl",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "For a guided review, start with the five-minute demo and keep this page open as a reference for roles, limits and guarantees.",
        },
      ],
    },
  ],
};

const es: DocsCopy = {
  meta: {
    title: "Caudal · documentación",
    description:
      "Guía de Caudal en Cardano Preprod: demo para jueces, roles, streams, seguridad, arquitectura y solución de problemas.",
  },
  header: {
    eyebrow: "Documentación",
    title: "Todo lo necesario para entender y probar Caudal",
    body: "Una guía para jueces, clientes y cualquier persona que quiera correr el demo: cómo funciona el protocolo, qué puede hacer cada rol, qué garantiza el contrato y dónde están los límites.",
    badge: "Demo en Preprod",
    updated: "Actualizado en diciembre de 2026 · post-auditoría",
  },
  toc: { label: "En esta página", mobile: "Abrir índice" },
  nav: { docs: "Docs" },
  footer: {
    note: "Caudal · pagos por segundo sobre Cardano Preprod. Este demo no opera con fondos reales.",
    back: "Volver a la landing",
  },
  sections: [
    {
      id: "overview",
      title: "Qué es Caudal",
      blocks: [
        {
          kind: "p",
          text: "Caudal convierte un sueldo en un stream: la empresa bloquea el monto una sola vez y el dinero se libera segundo a segundo. El trabajador cobra cuando lo decide, sin esperar el día de pago y sin pedirle permiso a nadie.",
        },
        {
          kind: "cards",
          items: [
            {
              title: "Pago por segundo",
              body: "El contrato calcula lo devengado hasta el momento del cobro. El tiempo hace el trabajo: no hace falta firmar para que el saldo avance.",
            },
            {
              title: "El script custodia el dinero",
              body: "El monto sale de la wallet de la empresa y queda bloqueado en un script de Cardano. No lo custodia Caudal ni una cuenta intermediaria.",
            },
            {
              title: "Cobro cuando quiera",
              body: "El trabajador retira el saldo disponible y el stream sigue corriendo con el resto. El cobro no tiene comisión.",
            },
            {
              title: "Cancelación sin perder lo ganado",
              body: "Si la empresa cancela, el trabajador conserva todo lo devengado y el excedente vuelve como cambio.",
            },
          ],
        },
        {
          kind: "note",
          tone: "warn",
          title: "Entorno de demo",
          text: "Todo corre en Cardano Preprod con tADA de prueba. Nunca use una frase semilla de mainnet ni una wallet con fondos reales en esta aplicación.",
        },
      ],
    },
    {
      id: "demo",
      title: "Demo en 5 minutos",
      blocks: [
        {
          kind: "p",
          text: "La forma más rápida de evaluar el proyecto es completar un ciclo entero: abrir un stream como empresa, cobrar como trabajador, cancelar como empresa y revisar el panel de admin.",
        },
        {
          kind: "steps",
          items: [
            {
              title: "Ingresar",
              body: "Abra la app con Lace o Eternl en Preprod, o agregue una cuenta de prueba desde una frase semilla en el navegador. La wallet es la identidad: no hay usuario ni contraseña.",
            },
            {
              title: "Abrir un stream como empresa",
              body: "Elija la solapa Empresa, ingrese la dirección del trabajador, 600 ADA y 30 días. Confirme la comisión de 4,50 ADA y firme en la wallet.",
            },
            {
              title: "Cobrar como trabajador",
              body: "Cambie a la wallet o cuenta del trabajador, espere unos segundos y cobre el saldo devengado. El resto del stream sigue corriendo.",
            },
            {
              title: "Cancelar como empresa",
              body: "Vuelva a la wallet de la empresa y cancele. El trabajador ya cobró lo devengado y el excedente regresa a la empresa.",
            },
            {
              title: "Revisar el panel de admin",
              body: "Con una wallet listada como admin, la app muestra solo el dashboard del protocolo: empresas, trabajadores, streams activas, actividad y pausa.",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          title: "¿Sin tADA?",
          text: "Pida ADA de prueba en el faucet de Cardano Preprod y recargue la app. La wallet necesita cubrir el monto, la comisión y el colateral.",
        },
        {
          kind: "list",
          items: [
            "Las cuentas locales de prueba viven solo en la pestaña y desaparecen al cerrarla; las seeds no se guardan en localStorage.",
            "El rol admin es exclusivo: una wallet admin no ve las vistas de empresa ni de trabajador.",
            "La primera vez que se usa una wallet no admin, se elige “Para pagar” o “Para cobrar”; la app muestra solo ese panel.",
            "La pausa del protocolo se cambia desde el CLI del proyecto. Frena aperturas, pero nunca bloquea cobros ni cancelaciones.",
          ],
        },
      ],
    },
    {
      id: "passport",
      title: "Pasaporte de ingresos",
      blocks: [
        {
          kind: "p",
          text: "El Pasaporte de ingresos convierte la nómina on-chain de un trabajador en una prueba de ingresos firmada. La wallet firma un JSON canónico con CIP-30 signData; el verificador público comprueba la firma y recalcula las métricas desde Cardano. Sin backend y sin mover fondos.",
        },
        {
          kind: "steps",
          items: [
            {
              title: "Generarlo",
              body: "Como trabajador, abra la app y busque la tarjeta Pasaporte de ingresos. Revise lo devengado, lo cobrado y lo disponible, elija el modo privado si solo quiere totales y firme.",
            },
            {
              title: "Compartir el JSON",
              body: "Copie o descargue el envelope firmado. Contiene las métricas, el vínculo con el protocolo, la foto temporal y las transacciones fuente.",
            },
            {
              title: "Verificarlo",
              body: "Abra /passport, pegue el JSON y ejecute el verificador. Muestra la firma, el vínculo con red/script/policy y si la recomputación on-chain coincide.",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          title: "Qué prueba",
          text: "Un pasaporte válido prueba que la wallet firmó la declaración y que las métricas coinciden con el script de Caudal en la foto firmada. Es una atestación, no una auditoría: lea la nota de privacidad antes de compartirlo.",
        },
        {
          kind: "links",
          items: [
            {
              label: "Abrir el verificador",
              body: "Pegue un pasaporte firmado y recalcúlelo contra Cardano Preprod.",
              hrefKey: "passport",
            },
            {
              label: "Especificación del pasaporte",
              body: "Esquema del payload, canonicalización, capas de verificación y límites.",
              hrefKey: "passportDoc",
            },
          ],
        },
      ],
    },
    {
      id: "roles",
      title: "Roles y permisos",
      blocks: [
        {
          kind: "p",
          text: "No hay registro ni backend de identidad. Cada wallet elige su uso (pagar o cobrar) al entrar por primera vez; el rol admin sale de la configuración.",
        },
        {
          kind: "table",
          head: ["Rol", "Quién lo ve", "Qué puede hacer"],
          rows: [
            [
              "Empresa",
              "Wallet que eligió “Para pagar”",
              "Abrir streams, cancelarlas y revisar las propias",
            ],
            [
              "Trabajador",
              "Wallet que eligió “Para cobrar”",
              "Ver el saldo devengado y cobrarlo cuando alcanza el mínimo",
            ],
            [
              "Admin",
              "Wallet incluida en PUBLIC_ADMIN_ADDRESSES",
              "Ver el protocolo completo, la pausa, la actividad y exportar CSV",
            ],
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "La primera vez, cada wallet no admin elige su uso: pagar (empresa) o cobrar (trabajador). La app muestra solo ese panel. El rol admin sale de la configuración; el panel de empresa no cobra y el de trabajador no cancela.",
        },
      ],
    },
    {
      id: "company",
      title: "Empresa: abrir un stream",
      blocks: [
        {
          kind: "p",
          text: "Abrir un stream es una sola transacción: acuña un NFT de recibo atado a un UTxO semilla, bloquea el monto en el script de pago y paga la comisión a la tesorería.",
        },
        {
          kind: "steps",
          items: [
            {
              title: "Ingresar la dirección del trabajador",
              body: "Debe ser una dirección de Preprod (addr_test1…). Caudal la valida antes de construir la transacción.",
            },
            {
              title: "Elegir monto y duración",
              body: "Mínimo 10 ADA, máximo 1.000.000.000 ADA; duración entre 1 y 365 días.",
            },
            {
              title: "Revisar la comisión",
              body: "0,75 % del monto, con un mínimo de 1,50 ADA. Para montos chicos la app muestra “sin cargo”. La empresa paga el monto más la comisión.",
            },
            {
              title: "Firmar y enviar",
              body: "La wallet firma. Cuando la transacción confirma, el stream aparece con su progreso y el tiempo restante.",
            },
          ],
        },
        {
          kind: "p",
          text: "La cancelación está disponible en la tarjeta del stream. Solo la puede firmar la empresa: el trabajador recibe lo devengado hasta ese segundo y el resto vuelve a la empresa como cambio. No queda ningún estado abierto.",
        },
      ],
    },
    {
      id: "worker",
      title: "Trabajador: cobrar",
      blocks: [
        {
          kind: "p",
          text: "La vista del trabajador muestra el saldo disponible, que es lo devengado menos lo ya cobrado, y un botón para cobrar.",
        },
        {
          kind: "list",
          items: [
            "El botón se habilita con al menos 1,50 ADA disponibles. La pausa del protocolo no bloquea los cobros.",
            "El cobro no tiene comisión: el trabajador recibe el 100 % de lo devengado.",
            "Si el saldo no alcanza el mínimo, la tarjeta indica cuánto falta.",
            "Al terminar la stream, el botón cambia a “Cobrar y cerrar”: paga todo y quema el recibo sin depender de la empresa.",
            "Si el remanente final no llega al mínimo de salida, la wallet del trabajador cubre la diferencia y la recupera en el mismo pago.",
          ],
        },
      ],
    },
    {
      id: "admin",
      title: "Admin: supervisión del protocolo",
      blocks: [
        {
          kind: "p",
          text: "El dashboard de admin es de solo lectura sobre el estado de la cadena y suma herramientas operativas para el demo. Muestra únicamente esta vista: los paneles de empresa y trabajador quedan ocultos.",
        },
        {
          kind: "cards",
          items: [
            {
              title: "Resumen del protocolo",
              body: "Empresas, trabajadores, streams activas, pausa, fondos bloqueados, a cobrar ahora, cobrado y comisiones de creación.",
            },
            {
              title: "Empresas y trabajadores",
              body: "Una tarjeta por empresa con sus streams, trabajadores, bloqueado, cobrado y rango de fechas. La tabla de trabajadores se despliega por empresa.",
            },
            {
              title: "Actividad on-chain",
              body: "Historial de la dirección del script con fecha, acción (apertura, cobro, cierre), empresa, trabajador, montos, comisión y link a Cardanoscan. Se carga de a 25.",
            },
            {
              title: "Alias y CSV",
              body: "Los alias se guardan en el localStorage del navegador y no se comparten entre admins. Empresas, trabajadores y actividad se pueden exportar a CSV.",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "La pausa del protocolo se aplica desde el CLI del proyecto con el script de Settings, así no se puede cambiar desde la web por error.",
        },
      ],
    },
    {
      id: "cloud",
      title: "Cuentas en la nube (opcional)",
      blocks: [
        {
          kind: "p",
          text: "Las cuentas en la nube agregan un ingreso con email además de la wallet. Son opcionales: el demo funciona completamente con wallets CIP-30 o cuentas locales de prueba.",
        },
        {
          kind: "list",
          items: [
            "Ingresar con email y contraseña, crear una cuenta o pedir un link por email.",
            "¿Olvidó la contraseña? La app envía un link de recuperación y permite definir una nueva.",
            "La primera vez se crea una passphrase del vault (mínimo 12 caracteres). Es distinta de la contraseña de la cuenta y desbloquea las cuentas cifradas.",
            "El servidor guarda solo ciphertext. La passphrase nunca sale del navegador y no se puede recuperar si se pierde.",
            "Si el vault no existe en el proyecto, la app oculta el panel en la nube en lugar de fallar.",
          ],
        },
        {
          kind: "note",
          tone: "warn",
          text: "Las cuentas en la nube sirven para alternar roles del demo desde un mismo navegador, pero siguen operando en Preprod. No guarde frases semilla reales.",
        },
      ],
    },
    {
      id: "security",
      title: "Seguridad y garantías",
      blocks: [
        {
          kind: "p",
          text: "La interfaz es una capa de comodidad. Las garantías viven en los validadores de Aiken y en los tests que los ejercitan.",
        },
        {
          kind: "cards",
          items: [
            {
              title: "Nunca paga de más",
              body: "Solo se puede retirar lo devengado hasta el inicio de la validez de la transacción. El contrato no confía en el reloj local.",
            },
            {
              title: "Nunca paga dos veces",
              body: "Cada cobro actualiza el estado del stream. El validador exige que lo retirado solo aumente y que el resto permanezca bloqueado.",
            },
            {
              title: "La pausa frena aperturas",
              body: "La policy de acuñación lee Settings: con la pausa activa no se abre ningún stream nuevo. Los cobros y cierres siguen funcionando.",
            },
            {
              title: "Escrituras firmadas por la wallet",
              body: "Cada escritura se construye en el navegador y la firma la wallet del usuario. No hay clave custodiada ni firmante del lado del servidor.",
            },
            {
              title: "Acceso a la red restringido",
              body: "Las lecturas pasan por un proxy de Koios del mismo origen con allowlist, métodos permitidos y rate limit. Una CSP estricta cubre scripts, estilos y conexiones.",
            },
            {
              title: "Identidades de prueba efímeras",
              body: "Las cuentas locales viven solo en sessionStorage y desaparecen al cerrar la pestaña; la app también borra seeds viejas de localStorage.",
            },
          ],
        },
        {
          kind: "note",
          tone: "warn",
          title: "Antes de mainnet",
          text: "El proyecto es un MVP de hackathon. Pasar a mainnet requiere desplegar Settings en la red destino y completar una auditoría externa; mainnet está inactivo a propósito.",
        },
      ],
    },
    {
      id: "architecture",
      title: "Arquitectura",
      blocks: [
        {
          kind: "p",
          text: "Caudal es una app estática de Astro + React que habla directo con Cardano Preprod. No hay backend de negocio: el único endpoint del servidor es el proxy de Koios.",
        },
        {
          kind: "table",
          head: ["Capa", "Tecnología", "Responsabilidad"],
          rows: [
            [
              "Interfaz",
              "Astro + React + Tailwind",
              "Landing, app, roles, formularios y panel admin",
            ],
            ["Wallet", "Mesh SDK + CIP-30", "Armar transacciones y pedir firmas"],
            [
              "Lecturas",
              "Koios mediante proxy del mismo origen",
              "UTxOs, datums, pausa y actividad",
            ],
            ["Contrato", "Aiken", "Script de stream, pausa de Settings y comisión a tesorería"],
            ["Nube", "Supabase (opcional)", "Auth por email y cuentas cifradas del vault"],
          ],
        },
        {
          kind: "p",
          text: "El estado de los streams vive en datums en la cadena. La app deriva saldos de esos datums y del historial de transacciones, así dos navegadores ven el mismo estado sin una base de datos compartida.",
        },
      ],
    },
    {
      id: "status",
      title: "Estado del proyecto y límites",
      blocks: [
        {
          kind: "list",
          items: [
            "Demo y MVP sobre Cardano Preprod; mainnet no está activo.",
            "Esta versión incluye los fixes de la auditoría: la pausa solo frena aperturas, ClaimFinal cierra sin depender de la empresa y los NFT de recibo son únicos.",
            "La revisión de seguridad del repositorio es interna y estática; no es una auditoría externa formal.",
            "Los alias compartidos requieren correr la migración de Supabase; el botón se oculta si la tabla no está disponible.",
            "Los alias son locales a cada navegador y no se sincronizan entre admins.",
            "Los CSV se generan en el navegador a partir del estado cargado.",
            "Con muchas streams o cuentas el dashboard puede crecer y pedir scroll.",
            "Si el remanente final no llega al mínimo de salida, “Cobrar y cerrar” usa la wallet del trabajador para cubrirlo y lo recupera en el mismo pago.",
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "El proyecto está preparado para una migración controlada a mainnet, pero se mantiene en Preprod hasta completar el deploy del contrato y la auditoría externa.",
        },
      ],
    },
    {
      id: "faq",
      title: "Preguntas y solución de problemas",
      blocks: [
        {
          kind: "faq",
          items: [
            {
              question: "La app dice que mi wallet está en mainnet",
              answer:
                "Cambie Lace o Eternl a Preprod y recargue la página. La app rechaza wallets de mainnet a propósito.",
            },
            {
              question: "No se detecta ninguna wallet",
              answer:
                "Instale Lace o Eternl, habilítela para este sitio y recargue. También puede usar una cuenta local de prueba desde una frase semilla.",
            },
            {
              question: "La wallet no tiene tADA",
              answer:
                "Pida ADA de prueba en el faucet de Cardano Preprod. La wallet también necesita tADA extra para la comisión y el colateral.",
            },
            {
              question: "¿La nómina es privada?",
              answer:
                "No. Los montos, las fechas y las direcciones son públicos en Cardano. Caudal no ofrece privacidad de nómina; los alias locales no ocultan los vínculos on-chain.",
            },
            {
              question: "No puedo cobrar",
              answer:
                "Verifique que haya al menos 1,50 ADA devengados. Si la stream ya terminó, use “Cobrar y cerrar”. La pausa del protocolo no bloquea los cobros; la tarjeta indica qué condición falta.",
            },
            {
              question: "Olvidé la passphrase del vault",
              answer:
                "No se puede recuperar: solo se guarda ciphertext y la passphrase nunca sale del navegador. Puede borrar las cuentas en la nube y empezar de nuevo.",
            },
            {
              question: "Una transacción fue rechazada",
              answer:
                "Recargue y reintente. Suele ser un UTxO ya gastado o un estado del protocolo desactualizado. Si persiste, revise el detalle técnico que aparece bajo el error.",
            },
            {
              question: "El servicio de la red está saturado",
              answer: "El proxy de Koios aplica rate limit. Espere unos segundos y reintente.",
            },
            {
              question: "¿La empresa puede recuperar el dinero en cualquier momento?",
              answer:
                "Cancelar devuelve solo el monto que todavía no se devengó. Todo lo ganado hasta ese segundo pertenece al trabajador.",
            },
            {
              question: "¿Cobrar tiene comisión?",
              answer:
                "No. La comisión de 0,75 % se cobra solo al abrir el stream, con un mínimo de 1,50 ADA.",
            },
            {
              question: "¿Dónde está el código?",
              answer:
                "El repositorio es público. Vea los recursos al final de esta página para la app, la landing y el código fuente.",
            },
          ],
        },
      ],
    },
    {
      id: "links",
      title: "Recursos",
      blocks: [
        {
          kind: "links",
          items: [
            {
              label: "Abrir la app",
              body: "Ingrese con una wallet de Preprod y corra el demo.",
              hrefKey: "app",
            },
            {
              label: "Landing",
              body: "La propuesta, el flujo en tres pasos y el resumen de seguridad.",
              hrefKey: "home",
            },
            {
              label: "App y contrato stream",
              body: "El frontend desplegado, los validadores de stream, el blueprint y los tests.",
              hrefKey: "repo",
            },
            {
              label: "Scaffold cardano-init",
              body: "ContractsLibrary, devnet y el scaffold original del monorepo. El validador de stream vive en el repo de la app.",
              hrefKey: "monorepo",
            },
            {
              label: "Verificación reproducible",
              body: "Typecheck, tests unitarios, build, E2E y Aiken con los comandos exactos.",
              hrefKey: "verification",
            },
            {
              label: "Changelog post-auditoría",
              body: "Pausa, ClaimFinal, seed del NFT, sesiones y cambios de entrega.",
              hrefKey: "changelog",
            },
            {
              label: "Faucet de Preprod",
              body: "Obtenga tADA para abrir streams y pagar comisiones.",
              hrefKey: "faucet",
            },
            {
              label: "Wallet Lace",
              body: "Wallet de navegador con soporte CIP-30 en Preprod.",
              hrefKey: "lace",
            },
            {
              label: "Wallet Eternl",
              body: "Wallet CIP-30 alternativa para el demo.",
              hrefKey: "eternl",
            },
          ],
        },
        {
          kind: "note",
          tone: "info",
          text: "Para una revisión guiada, empiece por la demo de 5 minutos y mantenga esta página abierta como referencia de roles, límites y garantías.",
        },
      ],
    },
  ],
};

export const docsCopy: Record<Locale, DocsCopy> = { en, es };
