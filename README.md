# AgentSetu

**Build reusable AI agents, inspect their execution and explore on-chain ownership.**

AgentSetu connects a visual agent builder with a Python execution service and a testnet NFT marketplace. Define an agent's instructions, model and tools; run a conversation with visible traces; then mint selected agent metadata as an ERC-721 token.

Created by **[Junaid Momin](https://github.com/junaidjmomin)**.

## Product Tour

![AgentSetu agent builder](docs/images/builder.png)

The screenshot shows the running local builder interface. It does not represent production usage or live investment activity.

## What Is Implemented

| Area | Implementation |
| --- | --- |
| Agent builder | Instructions, model selection, policy settings and tool configuration. |
| Agent library | Save and import agent specifications using local files, Redis or Blob storage. |
| Execution workspace | Next.js forwards run requests to FastAPI; Google ADK and LiteLLM execute the configured agent. |
| Tool controls | Explicit approval for sensitive tools, bounded tool steps and returned execution traces. |
| Agent registry | `AgentBrain` stores agent metadata in ERC-721 tokens. |
| Marketplace | List tokens, place bids, cancel listings and accept the highest bid. |

This is a development prototype. Model access requires a provider key; wallet and marketplace features require a correctly configured local chain or testnet.

## Architecture

```mermaid
flowchart LR
    user["User"] --> web["Next.js workspace"]
    web --> store["Agent storage adapter"]
    store --> data[("Local JSON / Redis / Blob")]
    web --> api["Next.js API routes"]
    api --> runner["FastAPI runner"]
    runner --> adk["Google ADK + LiteLLM"]
    adk --> model["OpenAI-compatible endpoint"]
    adk --> tools["Approved tools"]
    runner --> sessions[("Local session store")]
    runner -->|"Answer and trace"| api
    web --> wallet["User wallet"]
    wallet --> chain["AgentBrain + AgentMarketplace"]
```

[Detailed architecture and execution flows](docs/architecture.md)

## Run Locally

Use Node.js 22.13+ and Python 3.11+. The web interface can be explored without a model key or wallet.

```powershell
cd apps/web
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000.

To execute agents, open a second terminal from the repository root:

```powershell
python -m venv apps/agent/.venv
apps/agent/.venv/Scripts/Activate.ps1
python -m pip install -r apps/agent/requirements.txt
Copy-Item .env.example .env
# Configure your own model endpoint and LLM_API_KEY in .env.
cd apps/agent
python -m uvicorn agentsetu_runner.main:app --host 127.0.0.1 --port 8001
```

On macOS/Linux, use `source apps/agent/.venv/bin/activate` and `cp` in place of PowerShell activation/copy commands.

[Configuration, storage and contract setup](docs/setup.md)

## Repository Layout

```text
apps/
  web/                    Next.js UI, API routes and storage adapters
  agent/
    agentsetu_runner/      FastAPI, ADK execution, tools and sessions
contracts/
  relative/
    contracts/            ERC-721 registry and marketplace
    test/                 Local smart-contract behavior tests
docs/                     Architecture, setup and actual screenshots
```

## Verification

```powershell
# In apps/web
npm run lint
npm run build

# In contracts, then contracts/relative
npm ci
cd relative
npm ci
../node_modules/.bin/hardhat test

# In apps/agent, with its Python environment activated
python -m unittest discover -s tests -v
```

The runner tests use deterministic request fixtures and do not invoke a paid model, browser submission or blockchain transaction. Contract tests run on a simulated local chain.

Portfolio preparation checks: frontend lint and production build passed; 15 local contract tests and 12 runner API/schema tests passed. Live model access, external tools and public testnet deployments were not exercised.

## Scope and Tradeoffs

- Runtime storage is designed for development; JSON writes and sessions are not a distributed persistence layer.
- The runner supports powerful tools, including custom Python code. Run it only in a trusted environment.
- The ownership check in the Next.js run route is optional. This is not a production access-control guarantee.
- Minted agent prompts and metadata are public on-chain. Do not mint secrets or private instructions.
- No inference-proof protocol or production-scale decentralized storage system is implemented here.
- Included deployment addresses are configuration snapshots; redeploy and export addresses for your own environment.

## License

Original project code is licensed under the [MIT License](LICENSE), except
separately licensed components. The contracts toolchain package retains its
[ISC License](contracts/LICENSE), while Solidity files retain their MIT SPDX
headers. Third-party libraries, assets and existing notices keep their own terms.
