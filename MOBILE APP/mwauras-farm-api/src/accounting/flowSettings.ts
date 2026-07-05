import { eq, inArray } from 'drizzle-orm';
import { db } from '../db/client';
import { documents, systemSettings } from '../db/schema';
import { Conflict } from '../shared/errors/AppError';
import type { DocumentInput } from './types';

/**
 * Per-module document-flow rules (SAP-style). A rule requires a document to be
 * created FROM a valid predecessor (via baseLinks / Copy-From). Defaults are
 * permissive so nothing breaks before Copy-From (Phase 5) is wired; the owner
 * tightens them in Admin → Flow settings once copy-from is available.
 */
export interface FlowSettings {
  grpoRequiresPo: boolean; // a goods receipt must come from a Purchase Order
  apRequiresGrpo: boolean; // a purchase invoice must come from a GRPO
  prodReceiptRequiresOrder: boolean; // a production receipt must come from a Production Order
  allowPaymentOnAccount: boolean; // allow payments not applied to an invoice
}

const DEFAULTS: FlowSettings = {
  grpoRequiresPo: false,
  apRequiresGrpo: false,
  prodReceiptRequiresOrder: false,
  allowPaymentOnAccount: true,
};

const KEY = 'flow_settings';

export async function getFlowSettings(): Promise<FlowSettings> {
  const [row] = await db.select().from(systemSettings).where(eq(systemSettings.id, KEY));
  if (!row?.value) return DEFAULTS;
  try {
    return { ...DEFAULTS, ...(JSON.parse(row.value) as Partial<FlowSettings>) };
  } catch {
    return DEFAULTS;
  }
}

export async function setFlowSettings(partial: Partial<FlowSettings>): Promise<FlowSettings> {
  const next = { ...(await getFlowSettings()), ...partial };
  const value = JSON.stringify(next);
  await db.insert(systemSettings).values({ id: KEY, value }).onDuplicateKeyUpdate({ set: { value } });
  return next;
}

/** Enforces the configured flow rules for the document being posted. */
export async function assertFlowAllowed(input: DocumentInput): Promise<void> {
  const flow = await getFlowSettings();

  const requireBase = async (type: string, label: string) => {
    const links = input.baseLinks ?? [];
    if (links.length === 0) throw Conflict(`A ${label} must be created from a ${type} (flow rule). Use Copy-From on the ${type}.`);
    const bases = await db
      .select({ docType: documents.docType, status: documents.status })
      .from(documents)
      .where(inArray(documents.id, links.map((l) => l.baseDocId)));
    if (!bases.some((b) => b.docType === type && b.status !== 'voided')) {
      throw Conflict(`This ${label} must reference a valid ${type} (flow rule).`);
    }
  };

  if (input.docType === 'GRPO' && flow.grpoRequiresPo) await requireBase('PO', 'goods receipt (GRPO)');
  if (input.docType === 'AP_INVOICE' && flow.apRequiresGrpo) await requireBase('GRPO', 'purchase invoice');
  // Egg/flock production receipts aren't order-driven — exempt them.
  if (input.docType === 'PROD_RECEIPT' && flow.prodReceiptRequiresOrder && input.eggs == null && !input.flockId) {
    await requireBase('PROD_ORDER', 'production receipt');
  }
  if ((input.docType === 'INCOMING_PAYMENT' || input.docType === 'OUTGOING_PAYMENT') && !flow.allowPaymentOnAccount) {
    if (!input.baseLinks?.length) throw Conflict('On-account payments are disabled — apply this payment to an invoice (flow rule).');
  }
}
