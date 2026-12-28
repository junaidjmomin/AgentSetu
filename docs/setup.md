# Setup

## Web Interface

In `apps/web`, install with `npm ci`, copy `.env.example` to `.env.local` and run `npm run dev`.

`PYTHON_SERVICE_URL` defaults to `http://127.0.0.1:8001`. Set a reachable backend URL when deploying the web application.

Storage selection is automatic:

- Set `KV_REST_API_URL` and `KV_REST_API_TOKEN` for Upstash Redis.
- Otherwise set `BLOB_READ_WRITE_TOKEN` for Vercel Blob.
- Otherwise agent specifications use `apps/web/.data/agents.json`.

Do not put storage tokens in variables beginning with `NEXT_PUBLIC_`.

## Python Runner

Install `apps/agent/requirements.txt` in a virtual environment. Copy the root `.env.example` to `.env` and configure `LLM_API_KEY`, `PROXY_BASE_URL` and `DEFAULT_MODEL`.

The runner uses LiteLLM's OpenAI-compatible interface; this does not require OpenAI as the model provider. Use the key and model ID that match your chosen endpoint.

Start on port 8001 from `apps/agent`:

```sh
python -m uvicorn agentsetu_runner.main:app --host 127.0.0.1 --port 8001
```

`GET /health` checks liveness. A successful health response does not verify paid model access.

Browser tools additionally need Playwright and an installed browser. Do not use real browser profiles for demonstrations or commit login data. Tools that submit forms or use external services must only be exercised against accounts and destinations you control.

## Contracts

Install dependencies in both `contracts` and `contracts/relative`. Run tests from `contracts/relative`:

```sh
../node_modules/.bin/hardhat test
```

The config does not require real private keys for local tests. Do not fund or deploy using credentials that have ever been committed.

For a local interactive chain, run Hardhat node, deploy the contracts, then run `scripts/export-contracts.ts`. These are explicit development steps; they are not performed by the README or UI screenshot process.

Choose `NEXT_PUBLIC_CHAIN_ID` and `NEXT_PUBLIC_RPC_URL` to match your chain. Deployment JSON files contain public addresses, not secrets; they are not a guarantee that your local chain has matching contracts.

## Validation Limits

Model access, hosted storage credentials and public testnet deployments require separate configuration. Local API fixtures and simulated contract tests do not verify those external services.
