# AgentSetu Contracts

- `AgentBrain.sol`: ERC-721 agent metadata registry.
- `AgentMarketplace.sol`: listings, bids, refunds and seller-accepted transfers.

Install dependencies in the parent `contracts/` directory and this directory, then run:

```sh
../node_modules/.bin/hardhat test
```

Tests use Hardhat's simulated chain. No real private key or public testnet transaction is required.

See [setup](../../docs/setup.md) for chain configuration. Prompts stored on-chain are public. Retain the SPDX license declarations and third-party attribution when reusing these contracts.
