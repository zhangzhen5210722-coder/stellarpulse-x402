// StellarPulse x402 — Browser-native Stellar Testnet Agentic Settlement, Escrow & Soroban RPC Studio
(() => {
  const HORIZON_URL = "https://horizon-testnet.stellar.org";
  const SOROBAN_RPC_URL = "https://soroban-testnet.stellar.org";
  const FRIENDBOT_URL = "https://friendbot.stellar.org";
  const EXPLORER_TX = "https://stellar.expert/explorer/testnet/tx/";
  const LEDGER_KEY = "stellarpulse_x402_ledger_v1";

  const RESOURCES = {
    orderbook: {
      method: "GET",
      path: "/v1/dex/sdex-orderbook-alpha",
      priceXlm: "0.25",
      title: "SDEX Real-Time Orderbook Alpha",
      payload: {
        pair: "XLM/USDC",
        venue: "Stellar Native SDEX",
        bestBid: "0.2489",
        bestAsk: "0.2492",
        spreadBps: 12.04,
        depthTop5Xlm: 482500,
      },
    },
    inference: {
      method: "POST",
      path: "/v1/ai/reasoning-burst",
      priceXlm: "0.75",
      title: "Autonomous Agent Reasoning Burst",
      payload: {
        model: "stellar-agent-router-v1",
        tokensProcessed: 4096,
        settlementRail: "Stellar Testnet x402",
        verdict: "Route 62% via SDEX path-payment, 38% via Soroban AMM pool",
      },
    },
    oracle: {
      method: "GET",
      path: "/v1/oracle/usdc-fx-attestation",
      priceXlm: "0.15",
      title: "Cross-Border USDC FX Attestation",
      payload: {
        corridor: "USD -> NZD -> USDC",
        midRate: "1.7142",
        finalityTargetSeconds: 5,
        feeEstimateXlm: "0.0000100",
      },
    },
  };

  const state = {
    server: null,
    wallets: { buyer: null, provider: null, facilitator: null },
    activeChallenge: null,
    settledNonces: new Set(),
    ledger: [],
  };

  const $ = (id) => document.getElementById(id);

  function getSdk() {
    if (!window.StellarSdk) {
      throw new Error("Stellar SDK failed to load from CDN. Check internet connectivity.");
    }
    return window.StellarSdk;
  }

  function getHorizonServer() {
    if (!state.server) {
      const sdk = getSdk();
      const ServerCtor = sdk.Horizon?.Server || sdk.Server;
      state.server = new ServerCtor(HORIZON_URL);
    }
    return state.server;
  }

  function setStatus(kind, text) {
    $("globalStatus").className = `status-pill status-${kind}`;
    $("globalStatusText").textContent = text;
  }

  function showAlert(id, msg, isErr = false) {
    const el = $(id);
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
    el.classList.toggle("alert-error", isErr);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shortStr(s, head = 8, tail = 8) {
    const v = String(s || "");
    if (v.length <= head + tail + 3) return v;
    return `${v.slice(0, head)}…${v.slice(-tail)}`;
  }

  async function sha256Hex(obj) {
    const raw = typeof obj === "string" ? obj : JSON.stringify(obj);
    const bytes = new TextEncoder().encode(raw);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function randomNonceHex(len = 10) {
    const arr = new Uint8Array(Math.ceil(len / 2));
    crypto.getRandomValues(arr);
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, len);
  }

  function setFlowStep(stepReached) {
    for (let i = 1; i <= 4; i += 1) {
      $(`flow${i}`)?.classList.toggle("done", i <= stepReached);
    }
  }

  function loadLedger() {
    try {
      const saved = JSON.parse(localStorage.getItem(LEDGER_KEY) || "[]");
      if (Array.isArray(saved)) state.ledger = saved;
    } catch {
      state.ledger = [];
    }
    renderLedger();
  }

  function recordTx(entry) {
    state.ledger.unshift(entry);
    try {
      localStorage.setItem(LEDGER_KEY, JSON.stringify(state.ledger.slice(0, 50)));
    } catch {}
    renderLedger();
  }

  function renderLedger() {
    const count = state.ledger.length;
    $("txCountPill").textContent = `${count} tx${count === 1 ? "" : "s"}`;
    $("exportLedgerBtn").disabled = count === 0;
    const tbody = $("ledgerBody");
    if (!count) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">Execute an x402 settlement, atomic split, or escrow above to record live confirmed hashes here.</td></tr>`;
      return;
    }
    tbody.innerHTML = state.ledger
      .map(
        (tx) => `
      <tr>
        <td><strong>${escapeHtml(tx.type)}</strong><div class="muted small">${escapeHtml(tx.timestamp.slice(0, 19).replace("T", " "))}Z</div></td>
        <td class="mono small">${escapeHtml(tx.memo)}</td>
        <td class="mono small"><span style="color:#14f195">${escapeHtml(tx.amount)}</span><div class="muted">Ledger #${escapeHtml(tx.ledger)}</div></td>
        <td class="mono small"><a href="${EXPLORER_TX}${encodeURIComponent(tx.hash)}" target="_blank" rel="noopener">${escapeHtml(shortStr(tx.hash, 10, 10))} ↗</a></td>
        <td class="mono small" title="${escapeHtml(tx.receiptSha256)}">${escapeHtml(tx.receiptSha256.slice(0, 16))}…</td>
      </tr>
    `
      )
      .join("");
  }

  async function fundWithFriendbot(pubKey) {
    const res = await fetch(`${FRIENDBOT_URL}/?addr=${encodeURIComponent(pubKey)}`);
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Friendbot HTTP ${res.status}: ${body.slice(0, 140)}`);
    }
    return res.json();
  }

  async function fetchXlmBalance(pubKey) {
    const server = getHorizonServer();
    const acc = await server.loadAccount(pubKey);
    const native = acc.balances.find((b) => b.asset_type === "native");
    return native ? Number(native.balance).toFixed(4) : "0.0000";
  }

  async function refreshBalances() {
    if (!state.wallets.buyer) return;
    setStatus("busy", "Syncing balances...");
    try {
      const [b, p, f] = await Promise.all([
        fetchXlmBalance(state.wallets.buyer.publicKey()),
        fetchXlmBalance(state.wallets.provider.publicKey()),
        fetchXlmBalance(state.wallets.facilitator.publicKey()),
      ]);
      $("buyerBal").textContent = `${b} XLM`;
      $("providerBal").textContent = `${p} XLM`;
      $("facilitatorBal").textContent = `${f} XLM`;
      setStatus("ok", "Testnet Wallets Synced");
    } catch (err) {
      setStatus("err", "Sync Error");
      showAlert("walletAlert", err.message, true);
    }
  }

  async function provisionWallets() {
    showAlert("walletAlert", "");
    setStatus("busy", "Funding 3 Testnet wallets via Friendbot...");
    $("provisionWalletsBtn").disabled = true;

    try {
      const sdk = getSdk();
      const buyer = sdk.Keypair.random();
      const provider = sdk.Keypair.random();
      const facilitator = sdk.Keypair.random();

      $("buyerPub").textContent = buyer.publicKey();
      $("providerPub").textContent = provider.publicKey();
      $("facilitatorPub").textContent = facilitator.publicKey();
      $("buyerBal").textContent = "Funding...";
      $("providerBal").textContent = "Funding...";
      $("facilitatorBal").textContent = "Funding...";

      await Promise.all([
        fundWithFriendbot(buyer.publicKey()),
        fundWithFriendbot(provider.publicKey()),
        fundWithFriendbot(facilitator.publicKey()),
      ]);

      state.wallets = { buyer, provider, facilitator };
      $("refreshBalancesBtn").disabled = false;
      await refreshBalances();
      showAlert(
        "walletAlert",
        "All 3 ephemeral Ed25519 Stellar Testnet wallets are live & funded with 10,000 Testnet XLM each via Friendbot.",
        false
      );
      if (state.activeChallenge) {
        $("settle402Btn").disabled = false;
      }
      return {
        ok: true,
        buyer: buyer.publicKey(),
        provider: provider.publicKey(),
        facilitator: facilitator.publicKey(),
      };
    } catch (err) {
      setStatus("err", "Friendbot Error");
      showAlert("walletAlert", err.message || "Failed to provision Testnet wallets.", true);
      return { ok: false, error: err.message };
    } finally {
      $("provisionWalletsBtn").disabled = false;
    }
  }

  function request402Challenge() {
    showAlert("x402Alert", "");
    const key = $("resourceSelect").value;
    const resDef = RESOURCES[key];
    const nonce = `x402-${randomNonceHex(10)}`;
    const destination = state.wallets.provider
      ? state.wallets.provider.publicKey()
      : "Provision wallets above first";

    state.activeChallenge = {
      resourceKey: key,
      method: resDef.method,
      path: resDef.path,
      amountXlm: resDef.priceXlm,
      asset: "XLM (native)",
      network: "stellar:testnet",
      destination,
      memo: nonce,
      expiresAt: new Date(Date.now() + 180_000).toISOString(),
    };

    setFlowStep(1);
    $("x402HttpBadge").textContent = "HTTP 402 Payment Required";
    $("x402ProofBar").classList.add("hidden");
    $("x402Console").textContent =
      `>>> ${resDef.method} ${resDef.path} HTTP/1.1\n` +
      `<<< HTTP/1.1 402 Payment Required\n` +
      `<<< X-PAYMENT-SCHEME: stellar-x402-v1\n\n` +
      JSON.stringify({ error: "Payment Required", paymentChallenge: state.activeChallenge }, null, 2);

    $("settle402Btn").disabled = !state.wallets.buyer;
    if (!state.wallets.buyer) {
      showAlert("x402Alert", "Click 'Generate & Fund Agent Wallets' at the top first so the Buyer AI Agent has Testnet XLM to settle.", false);
    }
  }

  async function settle402Payment() {
    if (!state.wallets.buyer || !state.wallets.provider) {
      showAlert("x402Alert", "Please provision and fund the Testnet agent wallets first.", true);
      return;
    }
    if (!state.activeChallenge) request402Challenge();
    state.activeChallenge.destination = state.wallets.provider.publicKey();

    const ch = state.activeChallenge;
    if (state.settledNonces.has(ch.memo)) {
      showAlert("x402Alert", `Replay blocked: nonce ${ch.memo} was already settled. Request a new HTTP 402 challenge.`, true);
      return;
    }

    showAlert("x402Alert", "");
    $("settle402Btn").disabled = true;
    setStatus("busy", "Broadcasting Stellar x402 payment...");
    $("x402HttpBadge").textContent = "Settling on Stellar Testnet...";

    try {
      const sdk = getSdk();
      const server = getHorizonServer();
      const buyerAcc = await server.loadAccount(state.wallets.buyer.publicKey());
      const baseFee = await server.fetchBaseFee();

      const tx = new sdk.TransactionBuilder(buyerAcc, {
        fee: String(baseFee),
        networkPassphrase: sdk.Networks.TESTNET,
      })
        .addOperation(
          sdk.Operation.payment({
            destination: ch.destination,
            asset: sdk.Asset.native(),
            amount: ch.amountXlm,
          })
        )
        .addMemo(sdk.Memo.text(ch.memo))
        .setTimeout(60)
        .build();

      tx.sign(state.wallets.buyer);
      const t0 = performance.now();
      const submitted = await server.submitTransaction(tx);
      const settleMs = Math.round(performance.now() - t0);
      setFlowStep(2);

      // Step 3: Provider independently verifies tx + operations on Horizon
      const [txRecord, opsResp] = await Promise.all([
        fetch(`${HORIZON_URL}/transactions/${submitted.hash}`).then((r) => r.json()),
        fetch(`${HORIZON_URL}/transactions/${submitted.hash}/operations`).then((r) => r.json()),
      ]);

      const payOp = (opsResp._embedded?.records || []).find(
        (op) =>
          op.type === "payment" &&
          op.to === ch.destination &&
          Number(op.amount) >= Number(ch.amountXlm)
      );

      if (!txRecord.successful || txRecord.memo !== ch.memo || !payOp) {
        throw new Error("Independent Horizon verification failed to match destination, amount, or memo nonce.");
      }

      state.settledNonces.add(ch.memo);
      setFlowStep(3);

      const resDef = RESOURCES[ch.resourceKey];
      const receiptBody = {
        protocol: "stellar-x402-v1",
        network: "stellar:testnet",
        txHash: submitted.hash,
        ledger: txRecord.ledger,
        memo: ch.memo,
        payer: state.wallets.buyer.publicKey(),
        recipient: ch.destination,
        amountXlm: ch.amountXlm,
        feeChargedStroops: txRecord.fee_charged,
        finalityMs: settleMs,
        verifiedAt: new Date().toISOString(),
        unlockedResource: resDef.path,
      };
      const receiptSha256 = await sha256Hex(receiptBody);
      setFlowStep(4);

      $("x402HttpBadge").textContent = `HTTP 200 OK · ${settleMs} ms`;
      $("x402Console").textContent =
        `>>> ${resDef.method} ${resDef.path} HTTP/1.1\n` +
        `>>> X-PAYMENT-PROOF: stellar:testnet:${submitted.hash}\n` +
        `<<< HTTP/1.1 200 OK (Verified on Horizon Ledger #${txRecord.ledger} in ${settleMs} ms)\n\n` +
        JSON.stringify(
          {
            status: "unlocked",
            resource: resDef.title,
            data: resDef.payload,
            settlementReceipt: { ...receiptBody, receiptSha256 },
          },
          null,
          2
        );

      $("x402ProofBar").innerHTML =
        `<strong>Verified On-Chain Settlement:</strong> Ledger <code>#${txRecord.ledger}</code> · ` +
        `Fee <code>${txRecord.fee_charged} stroops</code> · ` +
        `<a href="${EXPLORER_TX}${submitted.hash}" target="_blank" rel="noopener">View on Stellar Expert (${shortStr(submitted.hash, 10, 10)}) ↗</a>`;
      $("x402ProofBar").classList.remove("hidden");

      recordTx({
        type: "x402 Micropayment",
        timestamp: receiptBody.verifiedAt,
        memo: ch.memo,
        amount: `${ch.amountXlm} XLM`,
        ledger: txRecord.ledger,
        hash: submitted.hash,
        receiptSha256,
        receipt: receiptBody,
      });

      await refreshBalances();
      setStatus("ok", `x402 Settled · ${settleMs} ms`);
      return { ok: true, hash: submitted.hash, ledger: txRecord.ledger, receiptSha256 };
    } catch (err) {
      setStatus("err", "Settlement Error");
      $("x402HttpBadge").textContent = "Settlement Failed";
      showAlert("x402Alert", err.message || "Stellar transaction failed.", true);
      return { ok: false, error: err.message };
    } finally {
      $("settle402Btn").disabled = false;
    }
  }

  async function executeAtomicSplit() {
    showAlert("escrowAlert", "");
    if (!state.wallets.buyer) {
      showAlert("escrowAlert", "Please click 'Generate & Fund Agent Wallets' at the top first.", true);
      return { ok: false, error: "Wallets not provisioned" };
    }
    const gross = Number($("splitAmountInput").value);
    if (!Number.isFinite(gross) || gross < 0.2) {
      showAlert("escrowAlert", "Enter a valid gross amount of at least 0.2 XLM.", true);
      return { ok: false, error: "Invalid amount" };
    }
    const memoText = ($("splitMemoInput").value || "x402-split").trim().slice(0, 28);
    const providerShare = (gross * 0.9).toFixed(4);
    const facilitatorShare = (gross * 0.1).toFixed(4);

    $("runSplitBtn").disabled = true;
    setStatus("busy", "Broadcasting atomic 2-op split...");
    $("splitOut").textContent = "Building atomic 2-operation Stellar transaction (90% Provider + 10% Facilitator)...";

    try {
      const sdk = getSdk();
      const server = getHorizonServer();
      const buyerAcc = await server.loadAccount(state.wallets.buyer.publicKey());
      const baseFee = await server.fetchBaseFee();

      const tx = new sdk.TransactionBuilder(buyerAcc, {
        fee: String(baseFee),
        networkPassphrase: sdk.Networks.TESTNET,
      })
        .addOperation(
          sdk.Operation.payment({
            destination: state.wallets.provider.publicKey(),
            asset: sdk.Asset.native(),
            amount: providerShare,
          })
        )
        .addOperation(
          sdk.Operation.payment({
            destination: state.wallets.facilitator.publicKey(),
            asset: sdk.Asset.native(),
            amount: facilitatorShare,
          })
        )
        .addMemo(sdk.Memo.text(memoText))
        .setTimeout(60)
        .build();

      tx.sign(state.wallets.buyer);
      const t0 = performance.now();
      const res = await server.submitTransaction(tx);
      const ms = Math.round(performance.now() - t0);

      const receipt = {
        type: "atomic-2op-split",
        txHash: res.hash,
        ledger: res.ledger,
        memo: memoText,
        grossXlm: gross.toFixed(4),
        providerLeg90Pct: providerShare,
        facilitatorLeg10Pct: facilitatorShare,
        operationsCount: 2,
        finalityMs: ms,
        explorerUrl: `${EXPLORER_TX}${res.hash}`,
      };
      const receiptSha256 = await sha256Hex(receipt);
      $("splitOut").textContent = JSON.stringify({ ...receipt, receiptSha256 }, null, 2);

      recordTx({
        type: "Atomic 2-Op Split",
        timestamp: new Date().toISOString(),
        memo: memoText,
        amount: `${gross.toFixed(2)} XLM (90/10)`,
        ledger: res.ledger,
        hash: res.hash,
        receiptSha256,
        receipt,
      });

      await refreshBalances();
      setStatus("ok", `Atomic Split · ${ms} ms`);
      return { ok: true, hash: res.hash, ledger: res.ledger };
    } catch (err) {
      setStatus("err", "Split Error");
      showAlert("escrowAlert", err.message, true);
      $("splitOut").textContent = `Error: ${err.message}`;
      return { ok: false, error: err.message };
    } finally {
      $("runSplitBtn").disabled = false;
    }
  }

  async function createEscrowBalance() {
    showAlert("escrowAlert", "");
    if (!state.wallets.buyer) {
      showAlert("escrowAlert", "Please click 'Generate & Fund Agent Wallets' at the top first.", true);
      return { ok: false, error: "Wallets not provisioned" };
    }
    const amt = Number($("escrowAmountInput").value);
    const timeoutSec = String($("escrowTimeoutSelect").value || "3600");
    if (!Number.isFinite(amt) || amt < 0.5) {
      showAlert("escrowAlert", "Enter an escrow amount of at least 0.5 XLM.", true);
      return { ok: false, error: "Invalid amount" };
    }

    $("runEscrowBtn").disabled = true;
    setStatus("busy", "Creating Claimable Balance escrow...");
    $("escrowOut").textContent = "Submitting Operation.createClaimableBalance with time-bounded refund predicate...";

    try {
      const sdk = getSdk();
      const server = getHorizonServer();
      const buyerAcc = await server.loadAccount(state.wallets.buyer.publicKey());
      const baseFee = await server.fetchBaseFee();
      const memoText = `escrow-${randomNonceHex(8)}`;

      const providerClaimant = new sdk.Claimant(
        state.wallets.provider.publicKey(),
        sdk.Claimant.predicateUnconditional()
      );
      const buyerRefundClaimant = new sdk.Claimant(
        state.wallets.buyer.publicKey(),
        sdk.Claimant.predicateNot(sdk.Claimant.predicateBeforeRelativeTime(timeoutSec))
      );

      const tx = new sdk.TransactionBuilder(buyerAcc, {
        fee: String(baseFee),
        networkPassphrase: sdk.Networks.TESTNET,
      })
        .addOperation(
          sdk.Operation.createClaimableBalance({
            asset: sdk.Asset.native(),
            amount: amt.toFixed(4),
            claimants: [providerClaimant, buyerRefundClaimant],
          })
        )
        .addMemo(sdk.Memo.text(memoText))
        .setTimeout(60)
        .build();

      tx.sign(state.wallets.buyer);
      const t0 = performance.now();
      const res = await server.submitTransaction(tx);
      const ms = Math.round(performance.now() - t0);

      const receipt = {
        type: "claimable-balance-escrow",
        txHash: res.hash,
        ledger: res.ledger,
        memo: memoText,
        escrowAmountXlm: amt.toFixed(4),
        providerClaimant: state.wallets.provider.publicKey(),
        buyerRefundAfterSeconds: Number(timeoutSec),
        finalityMs: ms,
        explorerUrl: `${EXPLORER_TX}${res.hash}`,
      };
      const receiptSha256 = await sha256Hex(receipt);
      $("escrowOut").textContent = JSON.stringify({ ...receipt, receiptSha256 }, null, 2);

      recordTx({
        type: "Claimable Escrow",
        timestamp: new Date().toISOString(),
        memo: memoText,
        amount: `${amt.toFixed(2)} XLM`,
        ledger: res.ledger,
        hash: res.hash,
        receiptSha256,
        receipt,
      });

      await refreshBalances();
      setStatus("ok", `Escrow Created · ${ms} ms`);
      return { ok: true, hash: res.hash, ledger: res.ledger };
    } catch (err) {
      setStatus("err", "Escrow Error");
      showAlert("escrowAlert", err.message, true);
      $("escrowOut").textContent = `Error: ${err.message}`;
      return { ok: false, error: err.message };
    } finally {
      $("runEscrowBtn").disabled = false;
    }
  }

  async function probeTelemetry() {
    showAlert("teleAlert", "");
    $("probeTelemetryBtn").disabled = true;
    setStatus("busy", "Probing Horizon + Soroban RPC...");

    try {
      const t0 = performance.now();
      const [feeRes, ledgersRes, sorobanHealth, sorobanLedger] = await Promise.all([
        fetch(`${HORIZON_URL}/fee_stats`).then((r) => r.json()),
        fetch(`${HORIZON_URL}/ledgers?order=desc&limit=5`).then((r) => r.json()),
        fetch(SOROBAN_RPC_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
        }).then((r) => r.json()),
        fetch(SOROBAN_RPC_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "getLatestLedger" }),
        }).then((r) => r.json()),
      ]);
      const rttMs = Math.round(performance.now() - t0);

      const ledgers = ledgersRes._embedded?.records || [];
      const latest = ledgers[0];
      const baseFee = feeRes.last_ledger_base_fee || "100";
      const p90Fee = feeRes.fee_charged?.p90 || baseFee;
      const sorStatus = sorobanHealth.result?.status || "unknown";
      const sorProto = sorobanLedger.result?.protocolVersion || "—";

      $("statLedger").textContent = latest ? Number(latest.sequence).toLocaleString() : "—";
      $("statLedgerSub").textContent = latest ? `Closed ${latest.closed_at.slice(11, 19)} UTC` : "Horizon sequence";
      $("statSoroban").textContent = sorStatus.toUpperCase();
      $("statSoroban").style.color = sorStatus === "healthy" ? "#14f195" : "#facc15";
      $("statSorobanSub").textContent = `Protocol v${sorProto} · Ledger #${sorobanLedger.result?.sequence || "—"}`;
      $("statFee").textContent = `${baseFee} / ${p90Fee}`;
      $("statFeeSub").textContent = "Base / P90 stroops (~$0.0000025)";
      $("statLatency").textContent = `${rttMs} ms`;
      $("statLatencySub").textContent = "Parallel Horizon + Soroban probe";

      $("ledgersBody").innerHTML = ledgers
        .map(
          (l) => `
        <tr>
          <td class="mono"><strong>#${Number(l.sequence).toLocaleString()}</strong></td>
          <td class="mono small">${escapeHtml(l.closed_at)}</td>
          <td class="mono">${Number(l.successful_transaction_count).toLocaleString()}</td>
          <td class="mono">${Number(l.operation_count).toLocaleString()}</td>
          <td><span class="tag tag-blue">v${escapeHtml(l.protocol_version)}</span></td>
        </tr>
      `
        )
        .join("");

      setStatus("ok", `Horizon + Soroban · ${rttMs} ms`);
      return { ok: true, latestLedger: latest?.sequence, sorobanStatus: sorStatus, sorobanProtocol: sorProto, rttMs };
    } catch (err) {
      setStatus("err", "Telemetry Error");
      showAlert("teleAlert", err.message, true);
      return { ok: false, error: err.message };
    } finally {
      $("probeTelemetryBtn").disabled = false;
    }
  }

  async function probeHorizonJitter() {
    showAlert("teleAlert", "");
    $("probeJitterBtn").disabled = true;
    $("jitterBadge").textContent = "Probing 5x...";
    try {
      const latencies = [];
      for (let i = 0; i < 5; i += 1) {
        const t0 = performance.now();
        await fetch(`${HORIZON_URL}/fee_stats`);
        const ms = Math.round(performance.now() - t0);
        latencies.push(ms);
        $("jitterBadge").textContent = `Probe ${i + 1}/5 (${ms} ms)`;
      }
      const min = Math.min(...latencies);
      const max = Math.max(...latencies);
      const avg = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length);
      const jitter = max - min;

      const w = 640;
      const h = 112;
      const padX = 36;
      const padY = 22;
      const span = Math.max(max - min, 20);
      const pts = latencies.map((ms, idx) => ({
        x: padX + (idx / 4) * (w - padX * 2),
        y: h - padY - ((ms - min) / span) * (h - padY * 2),
        ms,
      }));
      const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      const dots = pts
        .map(
          (p) =>
            `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#facc15" stroke="#060913" stroke-width="2" />` +
            `<text x="${p.x.toFixed(1)}" y="${Math.max(14, p.y - 9).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="11" font-family="monospace">${p.ms}ms</text>`
        )
        .join("");

      $("jitterBadge").textContent = `5 probes · jitter ${jitter} ms`;
      $("jitterContainer").innerHTML = `
        <div class="jitter-metrics">
          <div class="jitter-tile"><span>Min</span><strong style="color:#14f195">${min} ms</strong></div>
          <div class="jitter-tile"><span>Average</span><strong>${avg} ms</strong></div>
          <div class="jitter-tile"><span>Max Spike</span><strong style="color:#facc15">${max} ms</strong></div>
          <div class="jitter-tile"><span>Tail Jitter</span><strong style="color:#38bdf8">${jitter} ms</strong></div>
        </div>
        <svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
          <polyline fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${poly}" />
          ${dots}
        </svg>
      `;
      return { ok: true, latencies, min, avg, max, jitter };
    } catch (err) {
      showAlert("teleAlert", err.message, true);
      return { ok: false, error: err.message };
    } finally {
      $("probeJitterBtn").disabled = false;
    }
  }

  function exportLedger() {
    if (!state.ledger.length) return;
    const blob = new Blob([JSON.stringify(state.ledger, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `stellarpulse-x402-receipts-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function switchTab(tab) {
    document.querySelectorAll(".tab").forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll(".panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tab}`);
    });
  }

  // Bind UI
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  $("provisionWalletsBtn").addEventListener("click", provisionWallets);
  $("refreshBalancesBtn").addEventListener("click", refreshBalances);
  $("request402Btn").addEventListener("click", request402Challenge);
  $("settle402Btn").addEventListener("click", settle402Payment);
  $("runSplitBtn").addEventListener("click", executeAtomicSplit);
  $("runEscrowBtn").addEventListener("click", createEscrowBalance);
  $("probeTelemetryBtn").addEventListener("click", probeTelemetry);
  $("probeJitterBtn").addEventListener("click", probeHorizonJitter);
  $("exportLedgerBtn").addEventListener("click", exportLedger);

  loadLedger();

  // Expose hooks for automated live verification
  window.__stellarPulse = {
    provisionWallets,
    request402Challenge,
    settle402Payment,
    executeAtomicSplit,
    createEscrowBalance,
    probeTelemetry,
    probeHorizonJitter,
    switchTab,
    getState: () => state,
  };
})();
