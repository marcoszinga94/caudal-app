import type { Locale } from "./index";

export interface AppCopy {
  roles: Record<"admin" | "empresa" | "trabajador", string>;
  switch: { to: string; language: string };
  header: {
    walletConnected: string;
    signOut: string;
    rolesNav: string;
    permissions: string;
    detecting: string;
    missingConfig: (fields: string) => string;
    technicalDetail: string;
    retry: string;
  };
  dashboard: {
    availableNow: string;
    activeStreams: string;
    feeAtOpen: (fee: string) => string;
    creationFee: string;
    pauseUnknown: string;
    pausePaused: string;
    pauseActive: string;
    privacy: string;
    testBadge: string;
  };
  worker: {
    title: string;
    body: string;
    noStreams: string;
    streamsFor: (count: number) => string;
  };
  login: {
    title: string;
    body: string;
    walletTitle: string;
    noWallets: string;
    download: (wallet: string) => string;
    connecting: string;
    accountPick: string;
    cloudTitle: string;
    cloudBody: string;
    lock: string;
    signIn: string;
    signUp: string;
    emailLink: string;
    linkSentBefore: string;
    linkSentAfter: string;
    resetTitle: string;
    newPassword: string;
    repeatPassword: string;
    savePassword: string;
    saving: string;
    resetPasswordHint: (min: number) => string;
    passwordsDontMatch: string;
    passwordUpdated: string;
    resetSentBefore: string;
    resetSentAfter: string;
    sendResetLink: string;
    resetHint: string;
    backToSignIn: string;
    forgotPassword: string;
    definePassword: string;
    passwordFormTitle: string;
    passwordFormHint: string;
    useOtherEmail: string;
    email: string;
    emailPlaceholder: string;
    sendLink: string;
    sending: string;
    linkHint: string;
    accountPassword: string;
    showPassword: string;
    hidePassword: string;
    enter: string;
    entering: string;
    create: string;
    creating: string;
    signInHint: string;
    signUpHint: (min: number) => string;
    session: string;
    vaultPassword: string;
    vaultHint: (min: number) => string;
    lengthOk: string;
    missingChars: (count: number) => string;
    unlock: string;
    unlocking: string;
    exit: string;
    vaultFirstTime: string;
    noCloudAccounts: string;
    addAccount: string;
    importLocal: (count: number) => string;
    localTitle: string;
    localBody: string;
    add: string;
    noLocalAccounts: string;
    chainMissing: string;
    newAccount: string;
    editAccount: string;
    name: string;
    namePlaceholder: string;
    seed: string;
    seedPlaceholder: string;
    confirmTest: string;
    confirmError: string;
    warning: string;
    saveChanges: string;
    cancel: string;
    editAria: (label: string) => string;
    deleteAria: (label: string) => string;
  };
  purpose: {
    title: string;
    body: string;
    pay: string;
    payHint: string;
    collect: string;
    collectHint: string;
    cancel: string;
    change: string;
  };
  create: {
    title: string;
    body: string;
    recipientLabel: string;
    amountLabel: string;
    daysLabel: string;
    fee: (amount: string, percent: string) => string;
    noFee: string;
    max: (amount: string) => string;
    submit: string;
    signing: string;
    disabledHint: string;
    recipientRequired: string;
    recipientInvalid: string;
    amountMinimum: string;
    amountMaximum: (amount: string) => string;
    durationRange: string;
    pendingKicker: string;
    pendingTitle: string;
    pendingAmount: string;
    pendingRecipient: string;
    pendingEnds: string;
    pendingSigning: string;
    pendingSubmitting: string;
    pendingIndexing: string;
    pendingHint: string;
    pausedNote: string;
  };
  contacts: {
    title: string;
    body: string;
    add: string;
    edit: string;
    empty: string;
    firstName: string;
    lastName: string;
    account: string;
    accountPlaceholder: string;
    address: string;
    addressPlaceholder: string;
    save: string;
    cancel: string;
    delete: string;
    editAria: (name: string) => string;
    deleteAria: (name: string) => string;
    use: string;
    choose: string;
    useEmployee: string;
    chooseEmployee: string;
    required: string;
    invalidAddress: string;
    saved: string;
    noAccount: string;
  };
  streamCard: {
    from: string;
    to: string;
    stream: string;
    active: string;
    cancelled: string;
    available: string;
    claimedOf: (withdrawn: string, total: string) => string;
    endsIn: (duration: string) => string;
    cancel: string;
    claim: (amount: string) => string;
    claimFinal: (amount: string) => string;
    signing: string;
    cancelling: string;
    claiming: string;
    cancelNote: string;
    cancelSubsidy: (payout: string, extra: string) => string;
    minPayout: (minimum: string, missing: string) => string;
    finalTopUp: (extra: string) => string;
    pausedNote: string;
    explorer: string;
    updated: (time: string) => string;
  };
  emptyState: {
    title: string;
    empresa: string;
    trabajador: string;
    admin: string;
  };
  admin: {
    title: string;
    subtitle: string;
    refresh: string;
    exportCsv: string;
    companies: string;
    workers: string;
    activeStreams: string;
    pause: string;
    paused: string;
    active: string;
    unknown: string;
    locked: string;
    claimableNow: string;
    claimed: string;
    creationFee: string;
    tabCompanies: (count: number) => string;
    tabWorkers: (count: number) => string;
    tabActivity: string;
    viewsAria: string;
    aliasSaved: string;
    pausedNote: string;
    noCompanies: string;
    noWorkers: string;
    company: string;
    companyCounts: (workers: number, streams: number) => string;
    badgeStreams: (count: number) => string;
    badgeActive: (count: number) => string;
    badgeWorkers: (count: number) => string;
    workersPanelAria: string;
    historyTitle: string;
    historyBody: string;
    loading: string;
    loadMore: string;
    noTransactions: string;
    tableWorker: string;
    tableStreams: string;
    tableActive: string;
    tableTotal: string;
    tableClaimed: string;
    tableEnds: string;
    noWorkersTable: string;
    tableDate: string;
    tableAction: string;
    tableCompany: string;
    tableEmployee: string;
    tableAccrued: string;
    tableRemaining: string;
    tableFee: string;
    tableTx: string;
    actionCreate: string;
    actionClaim: string;
    actionCancel: string;
    openingFee: string;
    treasury: string;
    scriptAddress: string;
    notConfigured: string;
    copy: string;
    copied: string;
    copyError: string;
    copyAria: string;
    txAria: (txHash: string) => string;
    showWorkers: (count: number) => string;
    hideWorkers: string;
    aliasPlaceholder: string;
    aliasFor: (pkh: string) => string;
    aliasEdit: (pkh: string) => string;
    aliasSave: string;
    aliasCancel: string;
    aliasesShare: string;
    aliasesSyncing: string;
    aliasesShared: string;
    activityAria: string;
    companiesAria: string;
    statFrom: string;
    statTo: string;
  };
  progress: {
    preparingClaim: string;
    preparingCancel: string;
    walletReady: string;
    signingClaim: string;
    signingCancel: string;
    confirmingCancel: string;
    sending: string;
  };
}

const en: AppCopy = {
  roles: { admin: "Admin", empresa: "Company", trabajador: "Employee" },
  switch: { to: "Switch to Spanish", language: "Language" },
  header: {
    walletConnected: "wallet connected",
    signOut: "Sign out",
    rolesNav: "Roles",
    permissions: "Permissions derived from the wallet and the chain",
    detecting: "Detecting permissions…",
    missingConfig: (fields) => `Preprod configuration is missing: ${fields}. Complete it in`,
    technicalDetail: "Technical detail",
    retry: "Retry",
  },
  dashboard: {
    availableNow: "Available now",
    activeStreams: "Active streams",
    feeAtOpen: (fee) => `${fee} opening fee`,
    creationFee: "Creation fee",
    pauseUnknown: "unknown",
    pausePaused: "protocol paused",
    pauseActive: "protocol active",
    privacy:
      "Amounts, dates and addresses are public on Cardano. Caudal does not provide payroll privacy.",
    testBadge: "Preprod · tADA test funds · no real value",
  },
  worker: {
    title: "Your claim",
    body: "Sign in, check the available balance, and claim whenever you choose. Every claim keeps the rest running.",
    noStreams: "There are no streams for this wallet yet.",
    streamsFor: (count) => `${count} stream${count === 1 ? "" : "s"} in your name.`,
  },
  login: {
    title: "Sign in with your wallet",
    body: "Identity is the wallet and permissions come from the chain. Admin oversees the protocol, the company opens streams, and the employee claims. Cloud accounts are optional: they add an email sign in.",
    walletTitle: "CIP-30 wallet on Preprod",
    noWallets: "No wallets were detected. Install Lace or Eternl and reload the page.",
    download: (wallet) => `Download ${wallet}`,
    connecting: "Connecting…",
    accountPick:
      "The account is selected in the wallet window. To change accounts, sign out and connect again.",
    cloudTitle: "Cloud accounts",
    cloudBody:
      "Encrypted in Supabase. The account password and the vault passphrase are different: the latter never leaves this browser.",
    lock: "Lock",
    signIn: "Sign in",
    signUp: "Create account",
    emailLink: "Email link",
    linkSentBefore: "We sent a link to ",
    linkSentAfter: ". Open it on this device to sign in.",
    resetTitle: "Set your new password",
    newPassword: "New password",
    repeatPassword: "Repeat password",
    savePassword: "Save password",
    saving: "Saving…",
    resetPasswordHint: (min) =>
      `At least ${min} characters. This is the account password, different from the vault passphrase.`,
    passwordsDontMatch: "The passwords do not match.",
    passwordUpdated: "Password updated. You can now sign in with it.",
    resetSentBefore: "We sent an email to ",
    resetSentAfter: " with a link to set your password. Open it on this device.",
    sendResetLink: "Send password reset link",
    resetHint: "You will receive a Supabase email. Open it to set a new password.",
    backToSignIn: "Back to sign in",
    forgotPassword: "Forgot your password?",
    definePassword: "Set password",
    passwordFormTitle: "Set account password",
    passwordFormHint:
      "No email confirmation is needed. This is the account password, different from the vault passphrase.",
    useOtherEmail: "Use another email",
    email: "Email",
    emailPlaceholder: "you@example.com",
    sendLink: "Send access link",
    sending: "Sending…",
    linkHint:
      "You will receive a Supabase email with a link. The vault passphrase is requested afterwards.",
    accountPassword: "Account password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    enter: "Sign in",
    entering: "Signing in…",
    create: "Create account",
    creating: "Creating…",
    signInHint:
      "Use your cloud account password, not the vault one. If you do not have an account, create one.",
    signUpHint: (min) =>
      `The password must be at least ${min} characters. Supabase may ask you to confirm your email before signing in.`,
    session: "Session",
    vaultPassword: "Vault password",
    vaultHint: (min) =>
      `At least ${min} characters the first time. Existing vaults keep their password.`,
    lengthOk: "Acceptable length",
    missingChars: (count) => `${count} characters missing`,
    unlock: "Unlock",
    unlocking: "Unlocking…",
    exit: "Sign out",
    vaultFirstTime:
      "The first time, this password creates the vault. If you forget it, the accounts cannot be recovered.",
    noCloudAccounts: "There are no cloud accounts yet.",
    addAccount: "Add account",
    importLocal: (count) => `Import local (${count})`,
    localTitle: "Accounts in this browser",
    localBody:
      "To switch between admin, company, and employee without going through the wallet window. They live only in the current tab and disappear when you close it. Use them only on Preprod.",
    add: "Add",
    noLocalAccounts: "No accounts have been added yet.",
    chainMissing:
      "Preprod configuration is missing (Settings and treasury). Actions stay disabled until it is completed.",
    newAccount: "New account",
    editAccount: "Edit account",
    name: "Name",
    namePlaceholder: "Admin, Company, Employee",
    seed: "Seed phrase",
    seedPlaceholder: "twelve or twenty-four words separated by spaces",
    confirmTest: "I confirm this is a Preprod test account and not a real wallet.",
    confirmError: "Confirm that this is a Preprod test account and not a real wallet.",
    warning: "For Preprod testing only. Do not use a mainnet phrase or a wallet with real funds.",
    saveChanges: "Save changes",
    cancel: "Cancel",
    editAria: (label) => `Edit ${label}`,
    deleteAria: (label) => `Delete ${label}`,
  },
  purpose: {
    title: "How will you use this account?",
    body: "Choose once per wallet. Caudal will show only the panel for that use.",
    pay: "To pay",
    payHint: "Open streams and pay your team.",
    collect: "To collect",
    collectHint: "Receive and claim your payments.",
    cancel: "Back",
    change: "Change use",
  },
  create: {
    title: "Open a stream",
    body: "Lock the amount in the script and start accruing now.",
    recipientLabel: "Employee address",
    amountLabel: "Total amount (ADA)",
    daysLabel: "Duration (days)",
    fee: (amount, percent) =>
      `Opening fee: ${amount} ADA (${percent} %). Paid on top of the amount.`,
    noFee: "Opening fee: no charge for this amount.",
    max: (amount) => `Maximum: ${amount} ADA.`,
    submit: "Open stream",
    signing: "Signing…",
    disabledHint:
      "Settings and treasury are not configured in .env. Without them the contract has no parameters and the transaction cannot be built.",
    recipientRequired: "Enter the employee wallet address.",
    recipientInvalid:
      "That address is not valid. Copy it from the employee wallet; it must start with addr_test1.",
    amountMinimum: "The minimum amount is 10 ADA.",
    amountMaximum: (amount) => `The maximum amount is ${amount} ADA.`,
    durationRange: "The duration must be between 1 and 365 days.",
    pendingKicker: "New stream",
    pendingTitle: "Generating contract…",
    pendingAmount: "Amount",
    pendingRecipient: "Employee",
    pendingEnds: "Ends in",
    pendingSigning: "Sign in your wallet",
    pendingSubmitting: "Submitting transaction…",
    pendingIndexing: "Confirming on-chain…",
    pendingHint: "This can take a few seconds. You do not need to reload the page.",
    pausedNote: "The protocol is paused: you cannot open new streams. Claims still work.",
  },
  contacts: {
    title: "Contacts",
    body: "Save recipients once and reuse them when opening a new stream.",
    add: "Add contact",
    edit: "Edit contact",
    empty: "No contacts yet.",
    firstName: "First name",
    lastName: "Last name",
    account: "Account",
    accountPlaceholder: "Payroll, account 123…",
    address: "Account address",
    addressPlaceholder: "addr_test1…",
    save: "Save contact",
    cancel: "Cancel",
    delete: "Delete",
    editAria: (name) => `Edit ${name}`,
    deleteAria: (name) => `Delete ${name}`,
    use: "Use contact",
    choose: "Choose a saved contact",
    useEmployee: "Use payroll employee",
    chooseEmployee: "Choose an employee from the payroll",
    required: "First name, last name and address are required.",
    invalidAddress: "The address is not valid for this network.",
    saved: "Contact saved.",
    noAccount: "No account",
  },
  streamCard: {
    from: "From",
    to: "To",
    stream: "Stream",
    active: "active",
    cancelled: "cancelled",
    available: "Available",
    claimedOf: (withdrawn, total) => `${withdrawn} claimed of ${total} ADA`,
    endsIn: (duration) => `ends in ${duration}`,
    cancel: "Cancel",
    claim: (amount) => `Claim ${amount} ADA`,
    claimFinal: (amount) => `Claim and close ${amount} ADA`,
    signing: "Signing…",
    cancelling: "Cancelling…",
    claiming: "Claiming…",
    cancelNote:
      "On cancellation, the employee receives what has accrued up to the end of the transaction's validity window (a few minutes).",
    cancelSubsidy: (payout, extra) =>
      `Cancelling pays ${payout} ADA to the employee, including ${extra} ADA extra to meet the minimum output.`,
    minPayout: (minimum, missing) => `Minimum to claim: ${minimum} ADA. ${missing} ADA missing.`,
    finalTopUp: (extra) =>
      `Your wallet covers ${extra} ADA to meet the minimum and gets it back in the same payment.`,
    pausedNote: "Protocol paused: new streams cannot be opened, but claims keep working.",
    explorer: "View transaction on Cardanoscan",
    updated: (time) => `Updated ${time}`,
  },
  emptyState: {
    title: "Nothing here yet",
    empresa: "No stream has been opened yet. Use the form to create the first one.",
    trabajador: "This wallet is not the recipient of any stream.",
    admin: "There are no streams in the script.",
  },
  admin: {
    title: "Administration",
    subtitle:
      "Companies and employees derived from the streams in the script. Aliases are stored in this browser or shared with your cloud account.",
    refresh: "Refresh",
    exportCsv: "Export CSV",
    companies: "Companies",
    workers: "Employees",
    activeStreams: "Active streams",
    pause: "Pause",
    paused: "Paused",
    active: "Active",
    unknown: "Unknown",
    locked: "Locked",
    claimableNow: "Claimable now",
    claimed: "Claimed",
    creationFee: "Creation fee",
    tabCompanies: (count) => `Companies (${count})`,
    tabWorkers: (count) => `Employees (${count})`,
    tabActivity: "Activity",
    viewsAria: "Administration views",
    aliasSaved: "Alias saved in this browser.",
    pausedNote:
      "The protocol is paused: new streams cannot be opened. Claims and cancellations still work.",
    noCompanies: "There are no companies with streams in the script.",
    noWorkers: "There are no employees to show yet.",
    company: "Company",
    companyCounts: (workers, streams) =>
      `${workers} employee${workers === 1 ? "" : "s"} · ${streams} stream${streams === 1 ? "" : "s"}`,
    badgeStreams: (count) => `${count} streams`,
    badgeActive: (count) => `${count} active`,
    badgeWorkers: (count) => `${count} employees`,
    workersPanelAria: "Employees by company",
    historyTitle: "On-chain history",
    historyBody:
      "Transactions from the current script address. Closures are shown with the data the chain exposes.",
    loading: "Loading…",
    loadMore: "Load more",
    noTransactions: "There are no transactions yet.",
    tableWorker: "Employee",
    tableStreams: "Streams",
    tableActive: "Active",
    tableTotal: "Total",
    tableClaimed: "Claimed",
    tableEnds: "Ends",
    noWorkersTable: "No employees.",
    tableDate: "Date",
    tableAction: "Action",
    tableCompany: "Company",
    tableEmployee: "Employee",
    tableAccrued: "Accrued",
    tableRemaining: "Remaining",
    tableFee: "Fee",
    tableTx: "Tx",
    actionCreate: "Open",
    actionClaim: "Claim",
    actionCancel: "Close",
    openingFee: "Opening fee",
    treasury: "Treasury",
    scriptAddress: "Script address",
    notConfigured: "not configured",
    copy: "Copy",
    copied: "Copied",
    copyError: "Could not copy",
    copyAria: "Copy script address",
    txAria: (txHash) => `View transaction ${txHash} on Cardanoscan`,
    showWorkers: (count) => `Show employees (${count})`,
    hideWorkers: "Hide employees",
    aliasPlaceholder: "Name",
    aliasFor: (pkh) => `Alias for ${pkh}`,
    aliasEdit: (pkh) => `Edit alias for ${pkh}`,
    aliasSave: "Save alias",
    aliasCancel: "Cancel alias",
    aliasesShare: "Share aliases",
    aliasesSyncing: "Sharing…",
    aliasesShared: "Aliases shared",
    activityAria: "On-chain activity",
    companiesAria: "Companies",
    statFrom: "From",
    statTo: "To",
  },
  progress: {
    preparingClaim: "Preparing your wallet to receive the contract…",
    preparingCancel: "Preparing the wallet to cancel the contract…",
    walletReady: "Wallet ready. Signing the operation…",
    signingClaim: "Signing the claim…",
    signingCancel: "Signing the cancellation…",
    confirmingCancel: "Confirming the cancellation on-chain…",
    sending: "Submitting the transaction…",
  },
};

const es: AppCopy = {
  roles: { admin: "Admin", empresa: "Empresa", trabajador: "Trabajador" },
  switch: { to: "Cambiar a inglés", language: "Idioma" },
  header: {
    walletConnected: "wallet conectada",
    signOut: "Salir",
    rolesNav: "Roles",
    permissions: "Permisos derivados de la wallet y de la cadena",
    detecting: "Detectando permisos…",
    missingConfig: (fields) =>
      `Falta configuración para operar en Preprod: ${fields}. Complétela en`,
    technicalDetail: "Detalle técnico",
    retry: "Reintentar",
  },
  dashboard: {
    availableNow: "Disponible ahora",
    activeStreams: "Streams activos",
    feeAtOpen: (fee) => `comisión del ${fee} al abrir`,
    creationFee: "Comisión de apertura",
    pauseUnknown: "pausa desconocida",
    pausePaused: "protocolo pausado",
    pauseActive: "protocolo activo",
    privacy:
      "Los montos, fechas y direcciones son públicos en Cardano. Caudal no ofrece privacidad de nómina.",
    testBadge: "Preprod · tADA de prueba · sin valor real",
  },
  worker: {
    title: "Su cobro",
    body: "Ingrese, consulte el saldo disponible y cobre cuando lo decida. Cada cobro mantiene el resto en curso.",
    noStreams: "Todavía no hay streams para esta wallet.",
    streamsFor: (count) => `${count} stream${count === 1 ? "" : "s"} a su nombre.`,
  },
  login: {
    title: "Ingrese con su wallet",
    body: "La identidad es la wallet y los permisos se derivan de la cadena. El administrador supervisa el protocolo, la empresa abre streams y el trabajador cobra. Las cuentas en la nube son opcionales: agregan un inicio de sesión con email.",
    walletTitle: "Wallet CIP-30 en Preprod",
    noWallets: "No se detectaron wallets instaladas. Instale Lace o Eternl y recargue la página.",
    download: (wallet) => `Descargar ${wallet}`,
    connecting: "Conectando…",
    accountPick:
      "La cuenta se selecciona en la ventana de la wallet. Para cambiar de cuenta, cierre la sesión y vuelva a conectar.",
    cloudTitle: "Cuentas en la nube",
    cloudBody:
      "Cifradas en Supabase. La contraseña de la cuenta y la passphrase del vault son distintas: esta última nunca sale de este navegador.",
    lock: "Bloquear",
    signIn: "Iniciar sesión",
    signUp: "Crear cuenta",
    emailLink: "Enlace por email",
    linkSentBefore: "Enviamos un enlace a ",
    linkSentAfter: ". Ábralo en este dispositivo para ingresar.",
    resetTitle: "Defina su nueva contraseña",
    newPassword: "Nueva contraseña",
    repeatPassword: "Repita la contraseña",
    savePassword: "Guardar contraseña",
    saving: "Guardando…",
    resetPasswordHint: (min) =>
      `Mínimo ${min} caracteres. Es la contraseña de la cuenta, distinta de la passphrase del vault.`,
    passwordsDontMatch: "Las contraseñas no coinciden.",
    passwordUpdated: "Contraseña actualizada. Ya puede ingresar con ella.",
    resetSentBefore: "Enviamos un email a ",
    resetSentAfter: " con un enlace para definir su contraseña. Ábralo en este dispositivo.",
    sendResetLink: "Enviar enlace para cambiar contraseña",
    resetHint: "Recibirá un correo de Supabase. Ábralo para definir una contraseña nueva.",
    backToSignIn: "Volver a iniciar sesión",
    forgotPassword: "¿Olvidó su contraseña?",
    definePassword: "Definir contraseña",
    passwordFormTitle: "Definir contraseña de la cuenta",
    passwordFormHint:
      "No hace falta confirmar por email. La contraseña es de la cuenta, distinta de la passphrase del vault.",
    useOtherEmail: "Usar otro email",
    email: "Email",
    emailPlaceholder: "usted@ejemplo.com",
    sendLink: "Enviar enlace de acceso",
    sending: "Enviando…",
    linkHint:
      "Recibirá un correo de Supabase con un enlace. La passphrase del vault se solicita después.",
    accountPassword: "Contraseña de la cuenta",
    showPassword: "Mostrar contraseña",
    hidePassword: "Ocultar contraseña",
    enter: "Iniciar sesión",
    entering: "Ingresando…",
    create: "Crear cuenta",
    creating: "Creando…",
    signInHint:
      "Utilice la contraseña de su cuenta en la nube, no la del vault. Si no tiene cuenta, cree una.",
    signUpHint: (min) =>
      `La contraseña debe tener al menos ${min} caracteres. Supabase puede solicitar la confirmación del email antes de ingresar.`,
    session: "Sesión",
    vaultPassword: "Contraseña del vault",
    vaultHint: (min) =>
      `Mínimo ${min} caracteres si es la primera vez. Las bóvedas existentes conservan su contraseña.`,
    lengthOk: "Longitud aceptable",
    missingChars: (count) => `Faltan ${count} caracteres`,
    unlock: "Desbloquear",
    unlocking: "Abriendo…",
    exit: "Salir",
    vaultFirstTime:
      "La primera vez, esta contraseña crea el vault. Si la olvida, las cuentas no se podrán recuperar.",
    noCloudAccounts: "Todavía no hay cuentas en la nube.",
    addAccount: "Agregar cuenta",
    importLocal: (count) => `Importar locales (${count})`,
    localTitle: "Cuentas en este navegador",
    localBody:
      "Para alternar entre administrador, empresa y trabajador sin pasar por la ventana de la wallet. Se guardan solo en la pestaña actual y desaparecen al cerrarla. Úselas solo en Preprod.",
    add: "Agregar",
    noLocalAccounts: "Todavía no se agregó ninguna.",
    chainMissing:
      "Falta la configuración de Preprod (Settings y tesorería). Las acciones quedan deshabilitadas hasta completarla.",
    newAccount: "Nueva cuenta",
    editAccount: "Editar cuenta",
    name: "Nombre",
    namePlaceholder: "Admin, Empresa, Trabajador",
    seed: "Frase semilla",
    seedPlaceholder: "doce o veinticuatro palabras separadas por espacios",
    confirmTest: "Confirmo que es una cuenta de prueba de Preprod y no una wallet real.",
    confirmError: "Confirme que es una cuenta de prueba de Preprod y no una wallet real.",
    warning:
      "Solo para pruebas en Preprod. No utilice una frase de mainnet ni una wallet con fondos reales.",
    saveChanges: "Guardar cambios",
    cancel: "Cancelar",
    editAria: (label) => `Editar ${label}`,
    deleteAria: (label) => `Borrar ${label}`,
  },
  purpose: {
    title: "¿Para qué vas a usar esta cuenta?",
    body: "Elegí una vez por wallet. Caudal muestra solo el panel de ese uso.",
    pay: "Para pagar",
    payHint: "Abrí streams y pagá a tu equipo.",
    collect: "Para cobrar",
    collectHint: "Recibí y cobrá tus pagos.",
    cancel: "Volver",
    change: "Cambiar uso",
  },
  create: {
    title: "Abrir un stream",
    body: "Bloquea el monto en el script y comienza a devengarse de inmediato.",
    recipientLabel: "Dirección del trabajador",
    amountLabel: "Monto total (ADA)",
    daysLabel: "Duración (días)",
    fee: (amount, percent) =>
      `Comisión de apertura: ${amount} ADA (${percent} %). Se paga además del monto.`,
    noFee: "Comisión de apertura: sin cargo para este monto.",
    max: (amount) => `Máximo: ${amount} ADA.`,
    submit: "Abrir stream",
    signing: "Firmando…",
    disabledHint:
      "Falta configurar Settings y la tesorería en .env. Sin eso el contrato no tiene parámetros y la transacción no se puede construir.",
    recipientRequired: "Ingrese la dirección de la wallet del trabajador.",
    recipientInvalid:
      "La dirección no es válida. Cópiela de la wallet del trabajador; debe comenzar con addr_test1.",
    amountMinimum: "El monto mínimo es 10 ADA.",
    amountMaximum: (amount) => `El monto máximo es ${amount} ADA.`,
    durationRange: "La duración debe estar entre 1 y 365 días.",
    pendingKicker: "Nuevo stream",
    pendingTitle: "Generando contrato…",
    pendingAmount: "Monto",
    pendingRecipient: "Trabajador",
    pendingEnds: "Termina en",
    pendingSigning: "Firmá en la wallet",
    pendingSubmitting: "Enviando transacción…",
    pendingIndexing: "Confirmando en la cadena…",
    pendingHint: "Puede tardar unos segundos. No hace falta recargar la página.",
    pausedNote:
      "El protocolo está pausado: no se pueden abrir streams nuevas. Los cobros siguen funcionando.",
  },
  contacts: {
    title: "Contactos",
    body: "Guarda destinatarios una vez y reutilízalos al abrir una nueva stream.",
    add: "Agregar contacto",
    edit: "Editar contacto",
    empty: "Todavía no hay contactos.",
    firstName: "Nombre",
    lastName: "Apellido",
    account: "Cuenta",
    accountPlaceholder: "Nómina, cuenta 123…",
    address: "Dirección de la cuenta",
    addressPlaceholder: "addr_test1…",
    save: "Guardar contacto",
    cancel: "Cancelar",
    delete: "Eliminar",
    editAria: (name) => `Editar ${name}`,
    deleteAria: (name) => `Eliminar ${name}`,
    use: "Usar contacto",
    choose: "Elegir un contacto guardado",
    useEmployee: "Usar empleado de la nómina",
    chooseEmployee: "Elegir un empleado de la nómina",
    required: "Nombre, apellido y dirección son obligatorios.",
    invalidAddress: "La dirección no es válida para esta red.",
    saved: "Contacto guardado.",
    noAccount: "Sin cuenta",
  },
  streamCard: {
    from: "De",
    to: "Para",
    stream: "Stream",
    active: "activo",
    cancelled: "cancelado",
    available: "Disponible",
    claimedOf: (withdrawn, total) => `${withdrawn} cobrado de ${total} ADA`,
    endsIn: (duration) => `termina en ${duration}`,
    cancel: "Cancelar",
    claim: (amount) => `Cobrar ${amount} ADA`,
    claimFinal: (amount) => `Cobrar y cerrar ${amount} ADA`,
    signing: "Firmando…",
    cancelling: "Cancelando…",
    claiming: "Cobrando…",
    cancelNote:
      "Al cancelar, el trabajador recibe lo devengado hasta el cierre de la ventana de validez de la transacción (unos minutos).",
    cancelSubsidy: (payout, extra) =>
      `Al cancelar pagás ${payout} ADA al trabajador: incluye ${extra} ADA extra para cumplir el mínimo de salida.`,
    minPayout: (minimum, missing) => `Mínimo para cobrar: ${minimum} ADA. Faltan ${missing} ADA.`,
    finalTopUp: (extra) =>
      `Tu wallet cubre ${extra} ADA para llegar al mínimo y los recupera en el mismo pago.`,
    pausedNote:
      "Protocolo pausado: no se abren streams nuevas, pero los cobros siguen funcionando.",
    explorer: "Ver transacción en Cardanoscan",
    updated: (time) => `Actualizado ${time}`,
  },
  emptyState: {
    title: "Sin datos por ahora",
    empresa: "Todavía no se abrió ningún stream. Utilice el formulario para crear el primero.",
    trabajador: "Esta wallet no es destinataria de ningún stream.",
    admin: "No hay streams en el script.",
  },
  admin: {
    title: "Administración",
    subtitle:
      "Empresas y trabajadores derivados de los streams en el script. Los alias se guardan en este navegador o se comparten con tu cuenta en la nube.",
    refresh: "Actualizar",
    exportCsv: "Exportar CSV",
    companies: "Empresas",
    workers: "Trabajadores",
    activeStreams: "Streams activos",
    pause: "Pausa",
    paused: "Pausado",
    active: "Activo",
    unknown: "Desconocida",
    locked: "Bloqueado",
    claimableNow: "A cobrar ahora",
    claimed: "Cobrado",
    creationFee: "Comisión de creación",
    tabCompanies: (count) => `Empresas (${count})`,
    tabWorkers: (count) => `Trabajadores (${count})`,
    tabActivity: "Actividad",
    viewsAria: "Vistas de administración",
    aliasSaved: "Alias guardado en este navegador.",
    pausedNote:
      "El protocolo está pausado: no se abren streams nuevas. Los cobros y las cancelaciones siguen funcionando.",
    noCompanies: "No hay empresas con streams en el script.",
    noWorkers: "No hay trabajadores para mostrar todavía.",
    company: "Empresa",
    companyCounts: (workers, streams) =>
      `${workers} trabajador${workers === 1 ? "" : "es"} · ${streams} stream${streams === 1 ? "" : "s"}`,
    badgeStreams: (count) => `${count} streams`,
    badgeActive: (count) => `${count} activos`,
    badgeWorkers: (count) => `${count} trabajadores`,
    workersPanelAria: "Trabajadores por empresa",
    historyTitle: "Historial on-chain",
    historyBody:
      "Transacciones de la dirección actual del script. Los cierres se muestran con los datos que expone la cadena.",
    loading: "Cargando…",
    loadMore: "Cargar más",
    noTransactions: "Todavía no hay transacciones.",
    tableWorker: "Trabajador",
    tableStreams: "Streams",
    tableActive: "Activas",
    tableTotal: "Total",
    tableClaimed: "Cobrado",
    tableEnds: "Termina",
    noWorkersTable: "Sin trabajadores.",
    tableDate: "Fecha",
    tableAction: "Acción",
    tableCompany: "Empresa",
    tableEmployee: "Trabajador",
    tableAccrued: "Acumulado",
    tableRemaining: "Restante",
    tableFee: "Fee",
    tableTx: "Tx",
    actionCreate: "Apertura",
    actionClaim: "Cobro",
    actionCancel: "Cierre",
    openingFee: "Comisión al abrir",
    treasury: "Tesorería",
    scriptAddress: "Dirección del script",
    notConfigured: "sin configurar",
    copy: "Copiar",
    copied: "Copiada",
    copyError: "No se pudo copiar",
    copyAria: "Copiar dirección del script",
    txAria: (txHash) => `Ver transacción ${txHash} en Cardanoscan`,
    showWorkers: (count) => `Ver trabajadores (${count})`,
    hideWorkers: "Ocultar trabajadores",
    aliasPlaceholder: "Nombre",
    aliasFor: (pkh) => `Alias para ${pkh}`,
    aliasEdit: (pkh) => `Editar alias de ${pkh}`,
    aliasSave: "Guardar alias",
    aliasCancel: "Cancelar alias",
    aliasesShare: "Compartir alias",
    aliasesSyncing: "Compartiendo…",
    aliasesShared: "Alias compartidos",
    activityAria: "Actividad on-chain",
    companiesAria: "Empresas",
    statFrom: "Desde",
    statTo: "Hasta",
  },
  progress: {
    preparingClaim: "Preparando su wallet para recibir el contrato…",
    preparingCancel: "Preparando la wallet para cancelar el contrato…",
    walletReady: "Wallet lista. Ahora se firma la operación…",
    signingClaim: "Firmando el cobro…",
    signingCancel: "Firmando la cancelación…",
    confirmingCancel: "Confirmando la cancelación en la cadena…",
    sending: "Enviando la transacción…",
  },
};

export const appCopy: Record<Locale, AppCopy> = { en, es };
