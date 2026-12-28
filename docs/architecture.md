# Architecture

AgentSetu has three parts: a Next.js workspace, a Python agent runner and Solidity contracts.

## Boundaries

| Component | Responsibility |
| --- | --- |
| `apps/web/app/` | Builder, library, run view, minting and marketplace pages. |
| `apps/web/app/api/` | Agent CRUD and server-to-server runner requests. |
| `apps/web/lib/storage/` | Select Redis, Blob or local JSON persistence from configuration. |
| `apps/agent/agentsetu_runner/` | Validate AgentSpec, construct the ADK agent, resolve tools, manage sessions and return traces. |
| `AgentBrain.sol` | Mint ERC-721 tokens containing creator, prompt, name, description and tags. |
| `AgentMarketplace.sol` | Listings, escrowed bids, refunds, seller acceptance and token transfers. |

## Build and Run

```mermaid
sequenceDiagram
    actor User
    participant UI as Next.js workspace
    participant API as Next.js API
    participant Store as Configured agent storage
    participant Runner as FastAPI runner
    participant ADK as Google ADK and LiteLLM
    participant Model as Model endpoint
    User->>UI: Define prompt, model, policy and tools
    UI->>API: Save AgentSpec
    API->>Store: Persist specification
    User->>UI: Send message and approve tools if needed
    UI->>API: Run AgentSpec
    API->>Runner: POST /run
    Runner->>Runner: Validate request and sensitive-tool approval
    Runner->>ADK: Construct agent and restore session
    ADK->>Model: Execute configured model
    Model-->>ADK: Response or tool request
    ADK-->>Runner: Answer and execution events
    Runner->>Runner: Persist local conversation state
    Runner-->>API: Answer, session ID and trace
    API-->>UI: Render result
```

Local JSON is the fallback storage. Redis is selected when both KV variables are configured; Blob is selected when its token is configured and Redis is absent.

## Mint and Trade

```mermaid
sequenceDiagram
    actor Seller
    participant UI as Web marketplace
    participant Wallet
    participant Brain as AgentBrain
    participant Market as AgentMarketplace
    actor Buyer
    Seller->>UI: Select agent metadata
    UI->>Wallet: Request mint transaction
    Wallet->>Brain: Mint ERC-721 token
    Seller->>Wallet: Approve marketplace and create listing
    Wallet->>Market: Create listing
    Buyer->>Market: Submit bid with testnet funds
    Seller->>Market: Accept highest bid
    Market->>Brain: Transfer token to buyer
    Market-->>Seller: Settle sale
```

These are contract flows, not proof that a particular deployment is currently live. Local tests use simulated accounts and funds.

## Operational Limits

The API and tool runner are trusted development services. Tool approval is a product interaction, not a process sandbox. Browser tools maintain local profiles; session files and profiles must never be committed. Public runner deployment requires authentication, isolation and lifecycle controls beyond this prototype.

The app supports local Hardhat, Sepolia and 0G testnet configuration. The configured chain must match the exported contract addresses.
