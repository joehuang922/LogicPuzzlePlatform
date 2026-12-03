/**
 * Settle a puzzle saved past a gate timeout, in the background.
 *
 * The interactive gate has 15 s (the request must finish inside API Gateway's 29 s), so a
 * hard board can come back "unknown"; the admin may then save it anyway
 * (`allowUnverified`), and it is stored as "unknown" with no solution. This asks the
 * solver backfill Lambda (handlers/backfill.ts) to retry just that puzzle with the
 * largest budget it accepts, asynchronously: the save returns at once, and a few minutes
 * later the row holds the real verdict and solution (or stays "unknown" if even that
 * budget runs out). The backfill only writes if the puzzle is unchanged since it read it.
 */
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";

/** Per-puzzle budget for the background retry: the backfill handler's maximum. */
export const SETTLE_BUDGET_MS = 300_000;

export interface SettlePayload {
  ids: string[];
  retryUnknown: true;
  budgetMs: number;
}

export function settlePayload(id: string): SettlePayload {
  return { ids: [id], retryUnknown: true, budgetMs: SETTLE_BUDGET_MS };
}

type Invoke = (functionName: string, payload: SettlePayload) => Promise<void>;

let client: LambdaClient | null = null;
const invokeAsync: Invoke = async (functionName, payload) => {
  client ??= new LambdaClient({});
  await client.send(
    new InvokeCommand({
      FunctionName: functionName,
      InvocationType: "Event",
      Payload: new TextEncoder().encode(JSON.stringify(payload)),
    })
  );
};

/**
 * Start the background retry for `id`. Never throws: the save already succeeded, and a
 * puzzle left "unknown" can still be settled by the Solver rerun workflow. Returns
 * whether the retry was started.
 */
export async function settleInBackground(
  id: string,
  functionName: string | undefined = process.env.BACKFILL_FUNCTION_NAME,
  invoke: Invoke = invokeAsync
): Promise<boolean> {
  if (!functionName) return false;
  try {
    await invoke(functionName, settlePayload(id));
    return true;
  } catch (err) {
    console.error(`settleInBackground(${id}) failed: ${(err as Error).message}`);
    return false;
  }
}
