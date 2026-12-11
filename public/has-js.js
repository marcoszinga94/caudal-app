// Marca la página como hidratable antes del primer paint. Un script externo
// síncrono evita el inline y permite un CSP sin `'unsafe-inline'` para scripts.
document.documentElement.classList.add("has-js");
