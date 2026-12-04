import * as cr from "@bnbagent/studio-runtime/tools";
import { loadStudioToml } from "@bnbagent/studio-runtime/config";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { READ_TOOL_CATALOG } from "./readToolCatalog.js";

function defaultNetwork(): string {
  try {
    const cfg = loadStudioToml();
    return String(
      ((cfg.network ?? {}) as Record<string, unknown>).default ?? "bsc-testnet",
    );
  } catch {
    return "bsc-testnet";
  }
}

export const LLM_READ_TOOLS: ToolSet = {

  wallet_info: tool({
    description: READ_TOOL_CATALOG.wallet_info.description,
    inputSchema: z.object(READ_TOOL_CATALOG.wallet_info.inputSchema),
    execute: async () => cr.walletInfo(),
  }),
  balance_native: tool({
    description: READ_TOOL_CATALOG.balance_native.description,
    inputSchema: z.object(READ_TOOL_CATALOG.balance_native.inputSchema),
    execute: async ({ address, network }) =>
      cr.balanceNative(address ?? null, network ?? defaultNetwork()),
  }),
  balance_u: tool({

    description: READ_TOOL_CATALOG.balance_u.description,
    inputSchema: z.object(READ_TOOL_CATALOG.balance_u.inputSchema),
    execute: async ({ address, network }) =>
      cr.balanceU(address ?? null, network ?? defaultNetwork()),
  }),
  network_info: tool({
    description: READ_TOOL_CATALOG.network_info.description,
    inputSchema: z.object(READ_TOOL_CATALOG.network_info.inputSchema),
    execute: async ({ network }) => cr.networkInfo(network ?? defaultNetwork()),
  }),
  tx_status: tool({
    description: READ_TOOL_CATALOG.tx_status.description,
    inputSchema: z.object(READ_TOOL_CATALOG.tx_status.inputSchema),
    execute: async ({ tx_hash, network }) =>
      cr.txStatus(tx_hash, network ?? defaultNetwork()),
  }),

  agent_info: tool({

    description: READ_TOOL_CATALOG.agent_info.description,
    inputSchema: z.object(READ_TOOL_CATALOG.agent_info.inputSchema),
    execute: async ({ agent_id, network }) =>
      cr.agentInfo(agent_id, network ?? defaultNetwork()),
  }),
  agent_by_address: tool({

    description: READ_TOOL_CATALOG.agent_by_address.description,
    inputSchema: z.object(READ_TOOL_CATALOG.agent_by_address.inputSchema),
    execute: async ({ address, network }) =>
      cr.agentByAddress(address, network ?? defaultNetwork()),
  }),

  job_status: tool({

    description: READ_TOOL_CATALOG.job_status.description,
    inputSchema: z.object(READ_TOOL_CATALOG.job_status.inputSchema),
    execute: async ({ job_id, network }) =>
      cr.jobStatus(job_id, network ?? defaultNetwork()),
  }),
  job_list: tool({

    description: READ_TOOL_CATALOG.job_list.description,
    inputSchema: z.object(READ_TOOL_CATALOG.job_list.inputSchema),
    execute: async ({ limit, mine, network }) =>
      cr.jobList({ limit, mine, network: network ?? defaultNetwork() }),
  }),

};
