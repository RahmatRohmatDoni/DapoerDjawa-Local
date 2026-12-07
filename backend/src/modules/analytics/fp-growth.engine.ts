/**
 * FP-Growth association rule mining engine.
 *
 * Pure algorithmic module — no DB or framework dependencies.
 */

// ---------------------------------------------------------------------------
// Public interfaces
// ---------------------------------------------------------------------------

export interface FpGrowthRule {
  product_a: string;
  product_b: string;
  product_c: string | null;
  support: number;
  confidence: number;
  lift: number;
}

export interface FpGrowthProcessData {
  parameters: { minSupport: number; minConfidence: number; minSupportCount: number; totalTransactions: number };
  step1_allItems: Array<{ item: string; count: number; support: number }>;
  step2_frequentItems: Array<{ item: string; count: number; support: number; passed: boolean }>;
  step3_orderedTransactions: Array<{ original: string[]; ordered: string[] }>;
  step4_fpTree: object;
  step5_headerTable: Array<{ item: string; count: number }>;
  step6_conditionalPatterns: Array<{
    item: string;
    patterns: Array<{ path: string[]; count: number }>;
    frequentCondItems: Array<{ item: string; count: number }>;
    frequent3Itemsets: Array<{ items: string[]; count: number }>;
  }>;
  step7_frequentItemsets: Array<{ items: string[]; count: number; support: number }>;
  step8_rules: Array<
    FpGrowthRule & {
      supportPercent: string;
      confidencePercent: string;
      liftRatio: string;
      selectedForBundling: boolean;
    }
  >;
}

export interface FpGrowthResult {
  rules: FpGrowthRule[];
  processData: FpGrowthProcessData;
}

// ---------------------------------------------------------------------------
// FP-Tree node
// ---------------------------------------------------------------------------

export class FpTreeNode {
  item: string | null;
  count: number;
  parent: FpTreeNode | null;
  children: Map<string, FpTreeNode>;
  next: FpTreeNode | null;

  constructor(item: string | null, parent: FpTreeNode | null) {
    this.item = item;
    this.count = 0;
    this.parent = parent;
    this.children = new Map();
    this.next = null;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function serializeTree(node: FpTreeNode): object {
  const children: object[] = [];
  node.children.forEach((child) => children.push(serializeTree(child)));
  return { item: node.item || 'root', count: node.count, children };
}

// ---------------------------------------------------------------------------
// Core algorithm
// ---------------------------------------------------------------------------

/**
 * FP-Growth algorithm engine for mining association rules from transaction data.
 *
 * Implements the complete FP-Growth pipeline:
 * 1. Scan transactions to count item frequencies
 * 2. Filter items meeting minimum support threshold
 * 3. Order transactions by frequency (descending)
 * 4. Build FP-Tree with prefix sharing
 * 5. Create header table linking items to tree nodes
 * 6. Mine conditional pattern bases
 * 7. Extract frequent 2-itemsets and 3-itemsets
 * 8. Generate association rules with support, confidence, and lift
 *
 * @param transactions - Array of product name arrays (each inner array = one transaction)
 * @param minSupport - Minimum support threshold (0-1, e.g. 0.03 = 3%)
 * @param minConfidence - Minimum confidence threshold (0-1, e.g. 0.5 = 50%)
 * @returns Generated rules and visualization process data, or null when no frequent items exist
 */
const ITEMSET_KEY_SEP = '\u0000';
const LIFT_EPSILON = 1e-12;

export function runFpGrowth(
  transactions: string[][],
  minSupport: number,
  minConfidence: number,
): FpGrowthResult | null {
  if (
    !Number.isFinite(minSupport) || minSupport <= 0 || minSupport > 1 ||
    !Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1
  ) {
    return null;
  }

  const uniqueTransactions = transactions
    .map((basket) => Array.from(new Set(basket.map((i) => i.trim()).filter(Boolean))))
    .filter((basket) => basket.length > 0);
  const numTransactions = uniqueTransactions.length;
  if (numTransactions === 0) return null;
  const minSupportCount = Math.max(
    1,
    Math.ceil(Number((minSupport * numTransactions).toPrecision(12))),
  );

  // --- Step 1: count item frequencies ---
  const itemFrequencies = new Map<string, number>();
  uniqueTransactions.forEach((basket) => {
    basket.forEach((item) => {
      itemFrequencies.set(item, (itemFrequencies.get(item) || 0) + 1);
    });
  });

  const processStep1_allItems = Array.from(itemFrequencies.entries())
    .map(([item, count]) => ({ item, count, support: count / numTransactions }))
    .sort((a, b) => b.count - a.count || a.item.localeCompare(b.item));

  // --- Step 2: filter frequent items ---
  const frequentItems = Array.from(itemFrequencies.entries())
    .filter(([, count]) => count >= minSupportCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  if (!frequentItems.length) return null;

  const processStep2_frequentItems = frequentItems.map(([item, count]) => ({
    item, count, support: count / numTransactions, passed: true,
  }));

  // --- Step 3: order transactions by frequency ---
  const itemOrder = new Map<string, number>();
  frequentItems.forEach(([item], index) => itemOrder.set(item, index));

  const root = new FpTreeNode(null, null);
  const headerTable = new Map<string, { count: number; head: FpTreeNode | null }>();
  frequentItems.forEach(([item, count]) => headerTable.set(item, { count, head: null }));

  const processStep3_orderedTransactions: Array<{ original: string[]; ordered: string[] }> = [];

  uniqueTransactions.forEach((basket) => {
    const filteredSorted = basket
      .filter((item) => itemOrder.has(item))
      .sort((a, b) => itemOrder.get(a)! - itemOrder.get(b)!);
    if (!filteredSorted.length) return;

    if (processStep3_orderedTransactions.length < 20) {
      processStep3_orderedTransactions.push({ original: basket, ordered: filteredSorted });
    }

    // --- Step 4: build FP-Tree ---
    let currentNode = root;
    filteredSorted.forEach((item) => {
      if (currentNode.children.has(item)) {
        currentNode = currentNode.children.get(item)!;
        currentNode.count += 1;
      } else {
        const newNode = new FpTreeNode(item, currentNode);
        newNode.count = 1;
        currentNode.children.set(item, newNode);
        const header = headerTable.get(item)!;
        if (!header.head) {
          header.head = newNode;
        } else {
          let tail = header.head;
          while (tail.next) tail = tail.next;
          tail.next = newNode;
        }
        currentNode = newNode;
      }
    });
  });

  const processStep4_fpTree = serializeTree(root);

  // --- Step 5: header table ---
  const processStep5_headerTable = frequentItems.map(([item, count]) => ({ item, count }));

  // --- Step 6: mine conditional pattern bases ---
  const frequentItemsets: Array<{ items: string[]; count: number }> = [];
  const reversedItems = [...frequentItems].reverse();

  const processStep6_conditionalPatterns: Array<{
    item: string;
    patterns: Array<{ path: string[]; count: number }>;
    frequentCondItems: Array<{ item: string; count: number }>;
    frequent3Itemsets: Array<{ items: string[]; count: number }>;
  }> = [];

  for (const [item] of reversedItems) {
    const conditionalPatternBase: Array<{ path: string[]; count: number }> = [];
    let node = headerTable.get(item)?.head ?? null;

    while (node) {
      const path: string[] = [];
      let parent = node.parent;
      while (parent?.item) {
        path.push(parent.item);
        parent = parent.parent;
      }
      if (path.length) conditionalPatternBase.push({ path: path.reverse(), count: node.count });
      node = node.next;
    }

    const condItemFreq = new Map<string, number>();
    conditionalPatternBase.forEach(({ path, count }) => {
      path.forEach((pathItem) => {
        condItemFreq.set(pathItem, (condItemFreq.get(pathItem) || 0) + count);
      });
    });

    const freqCondItems = Array.from(condItemFreq.entries()).filter(([, count]) => count >= minSupportCount);

    // 2-itemsets: {condItem, item}
    freqCondItems.forEach(([condItem, count]) => {
      frequentItemsets.push({ items: [condItem, item].sort(), count });
    });

    // 3-itemsets: find pairs from freqCondItems that co-occur in conditional pattern base
    const found3Itemsets: Array<{ items: string[]; count: number }> = [];
    if (freqCondItems.length >= 2) {
      const freqCondNames = freqCondItems.map(([name]) => name);
      for (let i = 0; i < freqCondNames.length; i++) {
        for (let j = i + 1; j < freqCondNames.length; j++) {
          const a = freqCondNames[i];
          const b = freqCondNames[j];
          let coCount = 0;
          conditionalPatternBase.forEach(({ path, count }) => {
            if (path.includes(a) && path.includes(b)) coCount += count;
          });
          if (coCount >= minSupportCount) {
            const sorted = [a, b, item].sort();
            frequentItemsets.push({ items: sorted, count: coCount });
            found3Itemsets.push({ items: sorted, count: coCount });
          }
        }
      }
    }

    processStep6_conditionalPatterns.push({
      item,
      patterns: [...conditionalPatternBase].sort((a, b) => b.count - a.count),
      frequentCondItems: freqCondItems
        .map(([condItem, count]) => ({ item: condItem, count }))
        .sort((a, b) => b.count - a.count),
      frequent3Itemsets: [...found3Itemsets].sort((a, b) => b.count - a.count),
    });
  }

  // --- Step 7: collect & sort frequent 2- and 3-itemsets ---
  const uniqueItemsets = new Map<string, { items: string[]; count: number }>();
  frequentItemsets.forEach(({ items, count }) => {
    const key = items.join(ITEMSET_KEY_SEP);
    const existing = uniqueItemsets.get(key);
    if (!existing || count > existing.count) uniqueItemsets.set(key, { items, count });
  });

  const processStep7_frequentItemsets = Array.from(uniqueItemsets.values())
    .map(({ items, count }) => ({ items, count, support: count / numTransactions }))
    .sort((a, b) =>
      a.items.length - b.items.length ||
      b.count - a.count ||
      a.items.join(ITEMSET_KEY_SEP).localeCompare(b.items.join(ITEMSET_KEY_SEP)),
    );

  // --- Step 8: generate rules ---
  interface InternalRule extends FpGrowthRule {
    bundleItems: string[];
  }
  const internalRules: InternalRule[] = [];

  for (const { items, count: setCount } of uniqueItemsets.values()) {
    const support = setCount / numTransactions;

    if (items.length === 2) {
      // 2-itemset rules: A → B, B → A
      const [itemA, itemB] = items;
      const freqA = itemFrequencies.get(itemA)!;
      const freqB = itemFrequencies.get(itemB)!;
      const supportA = freqA / numTransactions;
      const supportB = freqB / numTransactions;
      const confAB = setCount / freqA;
      const liftAB = confAB / supportB;
      if (confAB >= minConfidence && liftAB > 1.0 + LIFT_EPSILON) {
        internalRules.push({
          product_a: itemA,
          product_b: itemB,
          product_c: null,
          support,
          confidence: confAB,
          lift: liftAB,
          bundleItems: [itemA, itemB],
        });
      }
      const confBA = setCount / freqB;
      const liftBA = confBA / supportA;
      if (confBA >= minConfidence && liftBA > 1.0 + LIFT_EPSILON) {
        internalRules.push({
          product_a: itemB,
          product_b: itemA,
          product_c: null,
          support,
          confidence: confBA,
          lift: liftBA,
          bundleItems: [itemB, itemA],
        });
      }
    } else if (items.length === 3) {
      // 3-itemset rules: {A,B} → C, {A,C} → B, {B,C} → A
      const [a, b, c] = items;
      const pairKeys = [
        { ante: [a, b], cons: c },
        { ante: [a, c], cons: b },
        { ante: [b, c], cons: a },
      ];
      for (const { ante, cons } of pairKeys) {
        const anteKey = [...ante].sort().join(ITEMSET_KEY_SEP);
        const anteEntry = uniqueItemsets.get(anteKey);
        if (!anteEntry) continue;
        const conf = setCount / anteEntry.count;
        const supportCons = itemFrequencies.get(cons)! / numTransactions;
        const lift = conf / supportCons;
        if (conf >= minConfidence && lift > 1.0 + LIFT_EPSILON) {
          internalRules.push({
            product_a: ante.join(', '),
            product_b: cons,
            product_c: ante[1] || null,
            support,
            confidence: conf,
            lift,
            bundleItems: [...ante, cons],
          });
        }
      }
    }
  }

  // Sort all qualifying rules by confidence DESC, lift DESC, support DESC
  internalRules.sort(
    (a, b) =>
      b.confidence - a.confidence ||
      b.lift - a.lift ||
      b.support - a.support ||
      a.product_a.localeCompare(b.product_a) ||
      a.product_b.localeCompare(b.product_b),
  );

  // Deduplicate: keep highest confidence per unordered product combination
  const seenBundles = new Set<string>();
  const uniqueInternalRules = internalRules.filter((r) => {
    const key = r.bundleItems.map((p) => p.trim().toLowerCase()).sort().join(ITEMSET_KEY_SEP);
    if (seenBundles.has(key)) return false;
    seenBundles.add(key);
    return true;
  });

  // Top 5 three-itemset + fill rest from two-itemset, max 10 total
  const unique3 = uniqueInternalRules.filter((r) => r.product_c).slice(0, 5);
  const unique2 = uniqueInternalRules.filter((r) => !r.product_c).slice(0, 10 - unique3.length);
  const selectedInternal = [...unique3, ...unique2];
  const selectedRuleSet = new Set(selectedInternal);

  const toPublicRule = (r: InternalRule): FpGrowthRule => ({
    product_a: r.product_a,
    product_b: r.product_b,
    product_c: r.product_c,
    support: r.support,
    confidence: r.confidence,
    lift: r.lift,
  });

  const finalRules: FpGrowthRule[] = selectedInternal.map(toPublicRule);

  const processStep8_rules = internalRules.map((r) => ({
    ...toPublicRule(r),
    supportPercent: (r.support * 100).toFixed(2) + '%',
    confidencePercent: (r.confidence * 100).toFixed(2) + '%',
    liftRatio: r.lift.toFixed(4),
    selectedForBundling: selectedRuleSet.has(r),
  }));

  return {
    rules: finalRules,
    processData: {
      parameters: { minSupport, minConfidence, minSupportCount, totalTransactions: numTransactions },
      step1_allItems: processStep1_allItems,
      step2_frequentItems: processStep2_frequentItems,
      step3_orderedTransactions: processStep3_orderedTransactions,
      step4_fpTree: processStep4_fpTree,
      step5_headerTable: processStep5_headerTable,
      step6_conditionalPatterns: processStep6_conditionalPatterns,
      step7_frequentItemsets: processStep7_frequentItemsets,
      step8_rules: processStep8_rules,
    },
  };
}
