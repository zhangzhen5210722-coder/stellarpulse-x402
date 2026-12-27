# StellarPulse x402

**Browser-Native Stellar Testnet x402 Agentic Micropayment Settlement, Atomic Multi-Op Splits, Native Claimable Balance Escrow & Soroban RPC Studio**

Built for **Stellar Hacks: Full Orbit** on DoraHacks.

- **Live Web App (GitHub Pages):** `https://zhangzhen5210722-coder.github.io/stellarpulse-x402/`
- **Public Repository:** `https://github.com/zhangzhen5210722-coder/stellarpulse-x402`
- **Network:** Stellar Testnet (`Test SDF Network ; September 2015` · Horizon + Soroban RPC Protocol v30)
- **License:** MIT (`LICENSE`)

---

## Verified On-Chain Stellar Testnet Proof Transactions

All transactions below were generated, signed with Ed25519 via `@stellar/stellar-sdk@13.1.0`, broadcast to `horizon-testnet.stellar.org`, and independently verified directly from `StellarPulse x402`:

| Primitive | Amount / Details | Testnet Ledger | Verifiable Tx Hash & Explorer Link |
| :--- | :--- | :--- | :--- |
| **1. x402 HTTP-402 Agent Micropayment** | `0.25 XLM` + unique `Memo.text("x402-...")` nonce + replay check + SHA-256 receipt `275445b590bf9905...` | `#6476119` | [`649e7c97c216e9101e892db0ca08c986473ff7b42150efcae040c713b0e1450c`](https://stellar.expert/explorer/testnet/tx/649e7c97c216e9101e892db0ca08c986473ff7b42150efcae040c713b0e1450c) |
| **2. Atomic 2-Operation Revenue Split** | `2.00 XLM` gross (`1.80 XLM` 90% Provider + `0.20 XLM` 10% Facilitator in 1 atomic tx) | `#6476120` | [`cb67a33f64b69b2239b0bed5a8b43cd0ea204afa76e2620efb2a9dfbb5bc87a8`](https://stellar.expert/explorer/testnet/tx/cb67a33f64b69b2239b0bed5a8b43cd0ea204afa76e2620efb2a9dfbb5bc87a8) |
| **3. Time-Bounded Claimable Balance Escrow** | `1.50 XLM` locked with Provider claim + Buyer 3,600s SLA refund predicate | `#6476121` | [`7bfa33dc98f56e2dd46e99a5f44e05c03d61040cb83adab0ac0dba8320213231`](https://stellar.expert/explorer/testnet/tx/7bfa33dc98f56e2dd46e99a5f44e05c03d61040cb83adab0ac0dba8320213231) |

**Funded Testnet Agent Accounts (Official Friendbot):**
- **Buyer AI Agent:** `GAZIJB5Y452F3XW5ZVQYYGLZHGEUMXP7R7RSY5FJPNO5UKBE2H7UXL4S`
- **API Provider Agent:** `GBGVTK6ZAAD44UXD3GULX2AGDD3QMK3CZPLAHLOIRBQHBALYYQW5Z2GE`
- **x402 Facilitator:** `GBV6ATHHSDZUKMQFQZLN2TVOHEJCRYSUZ7IHA5D2ZPFZPZHBNXYKXBIL`

You can also verify any hash directly against Horizon JSON:
```bash
curl -s https://horizon-testnet.stellar.org/transactions/649e7c97c216e9101e892db0ca08c986473ff7b42150efcae040c713b0e1450c
```

---

## What StellarPulse x402 Does

Autonomous AI agents calling metered APIs need sub-5-second finality, sub-cent transaction fees, replay-safe payment memos, atomic multi-party fee splits, and timeout-protected escrows — all native L1 primitives on Stellar.

1. **1-Click Ephemeral Testnet Agent Provisioning:** Generates 3 real Ed25519 Stellar keypairs (Buyer Agent, API Provider Agent, Facilitator) in browser memory and funds each with 10,000 Testnet XLM via official `friendbot.stellar.org`.
2. **x402 HTTP-402 Pay-Per-Call Settlement:**
   - Buyer requests a gated API resource (`GET /v1/dex/sdex-orderbook-alpha`, `POST /v1/ai/reasoning-burst`, or `GET /v1/oracle/usdc-fx-attestation`).
   - Provider issues a structured `HTTP 402 Payment Required` (`X-PAYMENT-SCHEME: stellar-x402-v1`) challenge with exact XLM price, destination account, and unique `x402-<nonce>` Memo.
   - Buyer signs & submits a real Stellar Testnet `Operation.payment` transaction to Horizon.
   - Provider independently queries `/transactions/{hash}` + `/operations` on Horizon to verify exact destination, amount, memo nonce, and replay protection, then unlocks the `200 OK` payload and seals a Web Crypto SHA-256 settlement receipt.
3. **Stellar Native Atomic Split & Time-Bounded Escrow:**
   - **Atomic 2-Op Split:** Settles 90% Provider + 10% Facilitator in one atomic Stellar transaction (`Operation.payment` × 2).
   - **Claimable Balance Escrow:** Creates a native `Operation.createClaimableBalance` where the Provider can claim unconditionally upon fulfillment and the Buyer holds a native `predicateNot(predicateBeforeRelativeTime(timeout))` refund clawback if the SLA expires.
4. **Live Horizon + Soroban RPC Telemetry & Jitter Lens:** Queries live `horizon-testnet.stellar.org` (`/fee_stats`, `/ledgers`) and `soroban-testnet.stellar.org` (`getHealth`, `getLatestLedger`) plus a 5-probe SVG latency sparkline.

---

## How to Run

### Option 1 — Instant Live Hosted Version (Zero Setup)
Open `https://zhangzhen5210722-coder.github.io/stellarpulse-x402/` in any modern browser:
1. Click **Generate & Fund Agent Wallets** (provisions 3 Testnet wallets via Friendbot).
2. Click **Step 1: Request Resource (Trigger HTTP 402)** → **Step 2: Sign, Broadcast & Verify on Stellar**.
3. Switch to **Tab 2** to test **Execute Live Atomic Split on Testnet** and **Create Live Claimable Balance Escrow**, or **Tab 3** for live **Horizon + Soroban RPC** telemetry.

### Option 2 — Run Locally (Zero Build Step / Zero Dependencies)
```bash
git clone https://github.com/zhangzhen5210722-coder/stellarpulse-x402.git
cd stellarpulse-x402
# Serve with any static HTTP server (e.g., Python or npx serve):
python3 -m http.server 8080
# Then open http://localhost:8080
```
*(No Node packages, bundler, API keys, or Mainnet secrets required.)*
