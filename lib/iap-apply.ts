import { createAdminClient } from "@/lib/supabase/server";
import { IAP_PRODUCTS, storeOf, type OwnedPurchase } from "@/lib/iap";

export interface IapApplyRow {
  balance: number;
  tier: string;
  applied: boolean;
  restored: boolean;
}

/** Doğrulanmış bir mağaza işlemini `iap_apply` (SQL, atomik + idempotent) ile uygular. `verify` ve `restore` aynı yolu kullanır. */
export async function applyPurchase(
  userId: string,
  p: OwnedPurchase,
): Promise<{ row: IapApplyRow } | { error: "user_mismatch" | "failed" }> {
  const product = IAP_PRODUCTS[p.productId];
  const { data, error } = await createAdminClient().rpc("iap_apply", {
    p_user: userId,
    p_product: p.productId,
    p_kind: product.kind,
    p_tier: product.tier ?? null,
    p_coins: product.coins,
    p_provider: storeOf(p.platform),
    p_tx: p.transactionId,
    p_sandbox: p.sandbox,
  });
  if (error) {
    if (error.message.includes("PURCHASE_USER_MISMATCH")) return { error: "user_mismatch" };
    console.error("[iap] uygulanamadı", { code: error.code });
    return { error: "failed" };
  }
  const row = (data as IapApplyRow[] | null)?.[0];
  return row ? { row } : { error: "failed" };
}
