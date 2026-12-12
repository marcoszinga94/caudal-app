# Caudal — Cardano protocol project
#
# The top level aggregates the tasks that terminate and compose: build, test,
# clean. Long-running / interactive tasks (dev servers, a local devnet) live in
# their component Justfile: `just -f <dir>/Justfile <task>`.
#
# The layout follows cardano-init: on-chain, off-chain, devnet and frontend.

set shell := ["bash", "-cu"]

default:
    @just --list

# Install the frontend dependencies only when needed. This keeps `just build`
# and `just test` self-contained on a fresh clone; the off-chain component has
# its own `_install` in off-chain/Justfile.
_install:
    @if [ ! -d node_modules ] || [ package.json -nt node_modules ] || [ package-lock.json -nt node_modules ]; then npm ci --no-fund --no-audit; fi

# --- On-chain (Aiken) ---
build-on-chain:
    @echo "▶ on-chain · building · Aiken"
    @just -f on-chain/Justfile build

test-on-chain:
    @echo "▶ on-chain · testing · Aiken"
    @just -f on-chain/Justfile test

# --- Off-chain (MeshJS) ---
build-off-chain:
    @echo "▶ off-chain · building · MeshJS"
    @just -f off-chain/Justfile build

test-off-chain:
    @echo "▶ off-chain · testing · MeshJS"
    @just -f off-chain/Justfile test

typecheck-off-chain:
    @echo "▶ off-chain · typechecking · TypeScript"
    @just -f off-chain/Justfile typecheck

# Verify a Caudal Payroll Passport JSON without a wallet or backend.
passport-verify file *flags:
    @echo "▶ off-chain · verifying payroll passport"
    @just -f off-chain/Justfile passport-verify {{file}} {{flags}}

# --- Frontend (Astro + React) ---
build-frontend: _install
    @echo "▶ frontend · building · Astro"
    @npm run build

test-frontend: _install
    @echo "▶ frontend · typechecking · Astro"
    @npm run typecheck
    @echo "▶ frontend · testing · Vitest"
    @npm test

test-e2e: build-frontend
    @echo "▶ frontend · testing · Playwright"
    @npx playwright test

# --- Devnet (Yaci DevKit) ---
test-integration:
    @echo "▶ devnet · integration test · Yaci DevKit"
    @just -f devnet/Justfile test

# Same as test-integration, but a missing/failed devnet is a hard failure.
# Use this in CI (or before submitting) to prove the E2E really ran.
test-integration-required:
    @echo "▶ devnet · integration test (required) · Yaci DevKit"
    @CARDANO_INIT_REQUIRE_DEVNET=1 just -f devnet/Justfile test

devnet:
    @just -f devnet/Justfile dev

# --- Aggregate tasks ---
# Build the on-chain component first: the off-chain and frontend consume
# blueprint/plutus.json.
build: build-on-chain build-off-chain build-frontend
    @echo "✓ Build complete"

test: build-on-chain test-on-chain test-off-chain test-frontend test-integration
    @echo "✓ All tests passed"

frontend: _install
    @npm run dev

smoke-preprod: _install
    @npm run smoke:preprod

clean:
    @just -f on-chain/Justfile clean
    @just -f off-chain/Justfile clean
    @just -f devnet/Justfile clean
    @rm -rf dist coverage playwright-report test-results
    @echo "✓ Clean complete"
