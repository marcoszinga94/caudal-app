import { lazy, Suspense } from "react";

// El panel completo (Mesh, store de streams y builder de transacciones) pesa
// más de 3 MB sin comprimir. Cargarlo con `lazy` lo saca del chunk de entrada:
// la ruta /app pinta el esqueleto de inmediato y el chunk pesado se descarga en
// paralelo, sin bloquear el primer render.
const AppShell = lazy(() => import("./AppShell"));

type Props = {
  locale: "es" | "en";
  alternateHref: string;
};

function Skeleton(props: { locale: "es" | "en" }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex min-h-[60vh] w-full max-w-6xl items-center justify-center px-6 py-10"
    >
      <div className="flex items-center gap-3 text-sm text-muted">
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent"
        />
        {props.locale === "es" ? "Cargando la aplicación…" : "Loading the app…"}
      </div>
    </div>
  );
}

export default function AppLoader(props: Props) {
  return (
    <Suspense fallback={<Skeleton locale={props.locale} />}>
      <AppShell {...props} />
    </Suspense>
  );
}
