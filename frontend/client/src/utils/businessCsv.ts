import type {
  CurrencyCode,
  Expense,
  ExpenseInput,
  Item,
  ItemInput,
  Sale,
  SaleInput,
} from '../types';
import { ApiError } from '../api/http';
import { csvInteger, csvJsonArray, csvStringArray, type CsvRecord } from './csv';

export const ITEM_CSV_HEADERS = [
  'id',
  'name',
  'quantity',
  'unitPriceCents',
  'currency',
  'originalPrice',
  'originalCurrency',
  'tags',
  'note',
  'isPublic',
  'createdAt',
  'updatedAt',
];
export const ITEM_IMPORT_HEADERS = [
  'name',
  'quantity',
  'unitPriceCents',
  'tags',
  'note',
  'isPublic',
];

export const SALE_CSV_HEADERS = [
  'id',
  'soldAt',
  'channelId',
  'channelName',
  'description',
  'tags',
  'totalCents',
  'currency',
  'originalAmount',
  'originalCurrency',
  'items',
  'hasUnsupportedDetails',
  'createdAt',
  'updatedAt',
];
export const SALE_IMPORT_HEADERS = ['soldAt', 'channelId', 'description', 'tags', 'items'];

export const EXPENSE_CSV_HEADERS = [
  'id',
  'incurredAt',
  'description',
  'tags',
  'totalCents',
  'currency',
  'originalAmount',
  'originalCurrency',
  'items',
  'createdAt',
  'updatedAt',
];
export const EXPENSE_IMPORT_HEADERS = ['incurredAt', 'description', 'tags', 'items'];

export function itemCsvRow(item: Item): Array<string | number | boolean | null> {
  return [
    item.id,
    item.name,
    item.quantity,
    item.unitPriceCents,
    item.currency,
    item.originalPrice,
    item.originalCurrency,
    JSON.stringify(item.tags),
    item.note,
    item.isPublic,
    item.createdAt,
    item.updatedAt,
  ];
}

export function saleCsvRow(sale: Sale): Array<string | number | boolean | null> {
  return [
    sale.id,
    sale.soldAt,
    sale.channel?.id ?? '',
    sale.channel?.name ?? '',
    sale.description,
    JSON.stringify(sale.tags),
    sale.totalCents,
    sale.currency,
    sale.originalAmount,
    sale.originalCurrency,
    JSON.stringify(sale.items.map(({ itemId, quantity }) => ({ itemId, quantity }))),
    saleHasUnsupportedCsvDetails(sale),
    sale.createdAt,
    sale.updatedAt,
  ];
}

export function saleHasUnsupportedCsvDetails(sale: Sale): boolean {
  return (
    sale.marketId !== null ||
    sale.commissionId !== null ||
    sale.miscId !== null ||
    sale.items.some(
      (line) => line.itemId === null || line.isFree || line.isTrade || line.kind !== 'ITEM',
    )
  );
}

export function expenseCsvRow(expense: Expense): Array<string | number | boolean | null> {
  return [
    expense.id,
    expense.incurredAt,
    expense.description,
    JSON.stringify(expense.tags),
    expense.totalCents,
    expense.currency,
    expense.originalAmount,
    expense.originalCurrency,
    JSON.stringify(
      expense.items.map((item) => ({
        itemId: item.itemId,
        description: item.itemId === null ? item.itemName : '',
        quantity: item.quantity,
        unitCostCents: item.unitCostCents,
        category: item.category,
        subcategory: item.subcategory,
        manufacturer: item.manufacturer,
        type: item.type,
      })),
    ),
    expense.createdAt,
    expense.updatedAt,
  ];
}

export function csvId(record: CsvRecord): number | undefined {
  const text = record.id?.trim() ?? '';
  if (!text) return undefined;
  const id = Number(text);
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('id must be a positive whole number.');
  return id;
}

/**
 * Updates the record with this id, or creates a new one when the row has no id or the id no longer
 * exists (e.g. re-importing an export after deleting records).
 */
export async function upsertFromCsv(
  id: number | undefined,
  update: (id: number) => Promise<unknown>,
  create: () => Promise<unknown>,
): Promise<'created' | 'updated'> {
  if (id) {
    try {
      await update(id);
      return 'updated';
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
  }
  await create();
  return 'created';
}

export function itemInputFromCsv(record: CsvRecord, currency: CurrencyCode = 'CAD'): ItemInput {
  return {
    name: requiredText(record, 'name'),
    quantity: csvInteger(record, 'quantity'),
    unitPriceCents: csvInteger(record, 'unitPriceCents'),
    currency,
    width: null,
    height: null,
    sizeUnit: null,
    amountSold: 0,
    tags: csvStringArray(record, 'tags'),
    note: record.note ?? '',
    isPublic: csvBoolean(record, 'isPublic'),
    isActive: true,
  };
}

export async function importItemFromCsv(
  record: CsvRecord,
  update: (id: number, input: Partial<ItemInput>) => Promise<unknown>,
  create: (input: ItemInput) => Promise<unknown>,
  currency: CurrencyCode = 'CAD',
): Promise<'created' | 'updated'> {
  const id = csvId(record);
  const input = itemInputFromCsv(record, currency);
  const { name, unitPriceCents, tags, note, isPublic } = input;
  const changes = { name, unitPriceCents, tags, note, isPublic };
  return upsertFromCsv(
    id,
    (existingId) => update(existingId, changes),
    () => create(input),
  );
}

export function saleInputFromCsv(record: CsvRecord): SaleInput {
  if (record.hasUnsupportedDetails && csvBoolean(record, 'hasUnsupportedDetails')) {
    throw new Error(
      'This sale has details that CSV import cannot preserve. Edit it on its sales page.',
    );
  }
  return {
    soldAt: requiredText(record, 'soldAt'),
    channelId: csvInteger(record, 'channelId'),
    description: record.description ?? '',
    tags: csvStringArray(record, 'tags'),
    items: csvJsonArray(record, 'items', isSaleItem),
  };
}

export function expenseInputFromCsv(
  record: CsvRecord,
  currency: CurrencyCode = 'CAD',
): ExpenseInput {
  const items = csvJsonArray(record, 'items', isExpenseItem).map((line) => ({
    ...line,
    category: line.category ?? '',
    subcategory: line.subcategory ?? '',
    manufacturer: line.manufacturer ?? '',
    type: line.type ?? 'other',
  }));
  return {
    incurredAt: requiredText(record, 'incurredAt'),
    currency,
    description: record.description ?? '',
    tags: csvStringArray(record, 'tags'),
    items,
  };
}

function requiredText(record: CsvRecord, column: string): string {
  const value = record[column]?.trim() ?? '';
  if (!value) throw new Error(`${column} is required.`);
  return value;
}

function csvBoolean(record: CsvRecord, column: string): boolean {
  const value = record[column]?.trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${column} must be true or false.`);
}

function isSaleItem(value: unknown): value is SaleInput['items'][number] {
  if (!value || typeof value !== 'object') return false;
  const line = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(line.itemId) &&
    Number(line.itemId) > 0 &&
    Number.isSafeInteger(line.quantity) &&
    Number(line.quantity) > 0
  );
}

function isExpenseItem(value: unknown): value is ExpenseInput['items'][number] {
  if (!value || typeof value !== 'object') return false;
  const line = value as Record<string, unknown>;
  return (
    (line.itemId === null || (Number.isSafeInteger(line.itemId) && Number(line.itemId) > 0)) &&
    typeof line.description === 'string' &&
    Number.isSafeInteger(line.quantity) &&
    Number(line.quantity) > 0 &&
    Number.isSafeInteger(line.unitCostCents) &&
    Number(line.unitCostCents) >= 0
  );
}
