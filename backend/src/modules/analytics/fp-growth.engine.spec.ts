import { runFpGrowth } from './fp-growth.engine';

describe('FP-Growth Engine', () => {
  // Realistic DapoerDjawa transaction data
  const transactions = [
    ['Nastar Classic', 'Kastengel Keju', 'Putri Salju'],
    ['Nastar Classic', 'Kastengel Keju'],
    ['Nastar Classic', 'Lidah Kucing'],
    ['Kastengel Keju', 'Sagu Keju'],
    ['Nastar Classic', 'Kastengel Keju', 'Sagu Keju'],
    ['Putri Salju', 'Lidah Kucing'],
    ['Nastar Classic', 'Putri Salju'],
    ['Kastengel Keju', 'Lidah Kucing', 'Sagu Keju'],
    ['Nastar Classic', 'Kastengel Keju', 'Lidah Kucing'],
    ['Nastar Classic', 'Sagu Keju'],
    ['Cookies Cokelat', 'Kue Kacang'],
    ['Nastar Classic', 'Kastengel Keju', 'Semprit Bunga'],
    ['Putri Salju', 'Sagu Keju', 'Lidah Kucing'],
    ['Nastar Classic', 'Kastengel Keju'],
    ['Kastengel Keju', 'Putri Salju', 'Cookies Cokelat'],
    ['Nastar Classic', 'Lidah Kucing', 'Sagu Keju'],
    ['Cookies Cokelat', 'Semprit Bunga'],
    ['Nastar Classic', 'Kastengel Keju', 'Cookies Cokelat'],
    ['Sagu Keju', 'Lidah Kucing'],
    ['Nastar Classic', 'Putri Salju', 'Kastengel Keju'],
  ];

  describe('basic functionality', () => {
    it('generates rules from valid transactions', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3);
      expect(result).not.toBeNull();
      expect(result!.rules.length).toBeGreaterThan(0);
      expect(result!.processData).toBeDefined();
    });

    it('returns correct process data structure (8 steps)', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3);
      expect(result).not.toBeNull();
      const pd = result!.processData;
      expect(pd.parameters).toBeDefined();
      expect(pd.step1_allItems).toBeDefined();
      expect(pd.step2_frequentItems).toBeDefined();
      expect(pd.step3_orderedTransactions).toBeDefined();
      expect(pd.step4_fpTree).toBeDefined();
      expect(pd.step5_headerTable).toBeDefined();
      expect(pd.step6_conditionalPatterns).toBeDefined();
      expect(pd.step7_frequentItemsets).toBeDefined();
      expect(pd.step8_rules).toBeDefined();
    });

    it('parameters reflect input values', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      const params = result.processData.parameters;
      expect(params.minSupport).toBe(0.15);
      expect(params.minConfidence).toBe(0.3);
      expect(params.totalTransactions).toBe(20);
      expect(params.minSupportCount).toBe(Math.ceil(0.15 * 20));
    });

    it('calculates support correctly (0 < support <= 1)', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const rule of result.rules) {
        expect(rule.support).toBeGreaterThan(0);
        expect(rule.support).toBeLessThanOrEqual(1);
      }
    });

    it('calculates confidence >= minConfidence and <= 1', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const rule of result.rules) {
        expect(rule.confidence).toBeGreaterThanOrEqual(0.3);
        expect(rule.confidence).toBeLessThanOrEqual(1);
      }
    });

    it('calculates lift > 1.0', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const rule of result.rules) {
        expect(rule.lift).toBeGreaterThan(1.0);
      }
    });

    it('limits to max 10 rules', () => {
      const result = runFpGrowth(transactions, 0.05, 0.1);
      expect(result).not.toBeNull();
      expect(result!.rules.length).toBeLessThanOrEqual(10);
    });
  });

  describe('edge cases', () => {
    it('returns null for empty transactions', () => {
      const result = runFpGrowth([], 0.05, 0.4);
      expect(result).toBeNull();
    });

    it('returns null for single-item transactions (no pairs possible)', () => {
      const singleItems = [['Nastar Classic'], ['Kastengel Keju'], ['Putri Salju']];
      const result = runFpGrowth(singleItems, 0.05, 0.4);
      // With single-item transactions there are no 2-itemsets, so either
      // null (no freq items at high support) or result with empty rules
      if (result) {
        expect(result.rules).toEqual([]);
      } else {
        expect(result).toBeNull();
      }
    });

    it('returns null when minSupport is too high', () => {
      const result = runFpGrowth(transactions, 0.99, 0.4);
      expect(result).toBeNull();
    });

    it('returns fewer rules when minConfidence is high', () => {
      const lowConf = runFpGrowth(transactions, 0.15, 0.3);
      const highConf = runFpGrowth(transactions, 0.15, 0.8);
      const lowCount = lowConf?.rules.length ?? 0;
      const highCount = highConf?.rules.length ?? 0;
      expect(highCount).toBeLessThanOrEqual(lowCount);
    });

    it('deduplicates duplicate items in a single transaction cleanly', () => {
      const dupes = [
        ['Nastar Classic', 'Nastar Classic', 'Kastengel Keju'],
        ['Nastar Classic', 'Kastengel Keju'],
        ['Putri Salju'],
      ];
      const result = runFpGrowth(dupes, 0.5, 0.3);
      expect(result).not.toBeNull();
      for (const rule of result!.rules) {
        expect(rule.confidence).toBeLessThanOrEqual(1);
        expect(rule.support).toBeLessThanOrEqual(1);
        expect(rule.product_a).not.toBe(rule.product_b);
      }
    });

    it('handles transactions where all items are unique across baskets', () => {
      const uniqueItems = [['A', 'B'], ['C', 'D'], ['E', 'F']];
      // Each item appears once — below any reasonable minSupport
      const result = runFpGrowth(uniqueItems, 0.5, 0.3);
      expect(result).toBeNull();
    });
  });

  describe('3-itemset rules', () => {
    it('generates 3-itemset rules when strong patterns exist', () => {
      // 15 3-item transactions + 5 unrelated transactions → lift > 1.0
      const threeItemTxns = [
        ...Array.from({ length: 15 }, () => [
          'Nastar Classic',
          'Kastengel Keju',
          'Putri Salju',
        ]),
        ...Array.from({ length: 5 }, () => ['Kue Kacang']),
      ];
      const result = runFpGrowth(threeItemTxns, 0.05, 0.3);
      expect(result).not.toBeNull();
      const threeItemRules = result!.rules.filter((r) => r.product_c);
      expect(threeItemRules.length).toBeGreaterThan(0);
    });

    it('limits 3-itemset rules to max 5', () => {
      const threeItemTxns = [
        ...Array.from({ length: 15 }, () => [
          'Nastar Classic',
          'Kastengel Keju',
          'Putri Salju',
        ]),
        ...Array.from({ length: 5 }, () => ['Kue Kacang']),
      ];
      const result = runFpGrowth(threeItemTxns, 0.05, 0.3)!;
      const threeItemRules = result.rules.filter((r) => r.product_c);
      expect(threeItemRules.length).toBeLessThanOrEqual(5);
    });
  });

  describe('rule properties', () => {
    it('all rules have required fields', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const rule of result.rules) {
        expect(rule.product_a).toBeDefined();
        expect(rule.product_b).toBeDefined();
        expect(typeof rule.support).toBe('number');
        expect(typeof rule.confidence).toBe('number');
        expect(typeof rule.lift).toBe('number');
        // product_c is either string or null
        expect(rule.product_c === null || typeof rule.product_c === 'string').toBe(true);
      }
    });

    it('product_a and product_b are different strings', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const rule of result.rules) {
        expect(rule.product_a).not.toBe(rule.product_b);
      }
    });

    it('step8_rules include formatted percentages', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const rule of result.processData.step8_rules) {
        expect(rule.supportPercent).toMatch(/^\d+\.\d{2}%$/);
        expect(rule.confidencePercent).toMatch(/^\d+\.\d{2}%$/);
        expect(rule.liftRatio).toMatch(/^\d+\.\d{4}$/);
      }
    });
  });

  describe('process data correctness', () => {
    it('step1 counts all items', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      const allItems = result.processData.step1_allItems;
      // Should contain every unique item from transactions
      const uniqueItems = new Set(transactions.flat());
      expect(allItems.length).toBe(uniqueItems.size);
    });

    it('step2 only includes items meeting minSupport', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      const minCount = Math.ceil(0.15 * 20); // 3
      for (const item of result.processData.step2_frequentItems) {
        expect(item.count).toBeGreaterThanOrEqual(minCount);
        expect(item.passed).toBe(true);
      }
    });

    it('step3 limits ordered transactions to max 20', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      expect(result.processData.step3_orderedTransactions.length).toBeLessThanOrEqual(20);
    });

    it('step4 fpTree has root node', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      const tree = result.processData.step4_fpTree as { item: string; children: unknown[] };
      expect(tree.item).toBe('root');
      expect(Array.isArray(tree.children)).toBe(true);
    });

    it('step5 header table entries match step2 frequent items', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      const headerItems = result.processData.step5_headerTable.map((h) => h.item).sort();
      const freqItems = result.processData.step2_frequentItems.map((f) => f.item).sort();
      expect(headerItems).toEqual(freqItems);
    });

    it('step7 itemsets sorted items are alphabetical', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const itemset of result.processData.step7_frequentItemsets) {
        const sorted = [...itemset.items].sort();
        expect(itemset.items).toEqual(sorted);
      }
    });

    it('step6 patterns and conditional items are sorted by count descending', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      for (const cp of result.processData.step6_conditionalPatterns) {
        for (let i = 1; i < cp.patterns.length; i++) {
          expect(cp.patterns[i - 1].count).toBeGreaterThanOrEqual(cp.patterns[i].count);
        }
        for (let i = 1; i < cp.frequentCondItems.length; i++) {
          expect(cp.frequentCondItems[i - 1].count).toBeGreaterThanOrEqual(cp.frequentCondItems[i].count);
        }
        for (let i = 1; i < cp.frequent3Itemsets.length; i++) {
          expect(cp.frequent3Itemsets[i - 1].count).toBeGreaterThanOrEqual(cp.frequent3Itemsets[i].count);
        }
      }
    });

    it('step7 itemsets are ordered by size ASC then count DESC', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      const list = result.processData.step7_frequentItemsets;
      for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1];
        const curr = list[i];
        expect(prev.items.length).toBeLessThanOrEqual(curr.items.length);
        if (prev.items.length === curr.items.length) {
          expect(prev.count).toBeGreaterThanOrEqual(curr.count);
        }
      }
    });

    it('step8 rules are sorted by confidence DESC and selectedForBundling matches persisted rules', () => {
      const result = runFpGrowth(transactions, 0.15, 0.3)!;
      const step8 = result.processData.step8_rules;
      for (let i = 1; i < step8.length; i++) {
        expect(step8[i - 1].confidence).toBeGreaterThanOrEqual(step8[i].confidence);
      }
      const selectedCount = step8.filter((r) => r.selectedForBundling).length;
      expect(selectedCount).toBe(result.rules.length);
    });
  });

  describe('determinism', () => {
    it('same input produces same output', () => {
      const r1 = runFpGrowth(transactions, 0.15, 0.3);
      const r2 = runFpGrowth(transactions, 0.15, 0.3);
      expect(r1!.rules).toEqual(r2!.rules);
    });

    it('breaks tied frequencies deterministically by item name', () => {
      const t1 = [['Beta', 'Alpha'], ['Beta', 'Alpha'], ['Gamma']];
      const t2 = [['Alpha', 'Beta'], ['Alpha', 'Beta'], ['Gamma']];
      const r1 = runFpGrowth(t1, 0.5, 0.5)!;
      const r2 = runFpGrowth(t2, 0.5, 0.5)!;
      expect(r1.processData.step2_frequentItems).toEqual(r2.processData.step2_frequentItems);
      expect(r1.processData.step4_fpTree).toEqual(r2.processData.step4_fpTree);
    });
  });

  describe('production-grade edge cases', () => {
    it('avoids IEEE-754 ceil off-by-one for 0.07, 0.14, 0.28 on N=100', () => {
      const baskets100: string[][] = Array.from({ length: 100 }, (_, i) =>
        i < 14 ? ['A', 'B'] : ['C'],
      );
      const r07 = runFpGrowth(baskets100, 0.07, 0.5)!;
      const r14 = runFpGrowth(baskets100, 0.14, 0.5)!;
      const r28 = runFpGrowth(baskets100, 0.28, 0.5)!;
      expect(r07.processData.parameters.minSupportCount).toBe(7);
      expect(r14.processData.parameters.minSupportCount).toBe(14);
      expect(r28.processData.parameters.minSupportCount).toBe(28);
      // With exact minSupportCount=14, A and B (count 14) MUST pass
      expect(r14.processData.step2_frequentItems.map((i) => i.item)).toContain('A');
      expect(r14.rules.length).toBeGreaterThan(0);
    });

    it('handles product names containing pipe "|" or comma ", " safely without corruption', () => {
      const tricky: string[][] = [
        ['Kue | A', 'Kue B, Spesial'],
        ['Kue | A', 'Kue B, Spesial'],
        ['Kue | A', 'Kue B, Spesial'],
        ['Kue C'],
      ];
      const res = runFpGrowth(tricky, 0.5, 0.5)!;
      expect(res.processData.step7_frequentItemsets).toHaveLength(1);
      expect(res.processData.step7_frequentItemsets[0].items).toEqual(['Kue B, Spesial', 'Kue | A']);
      // Deduplication keeps 1 direction for the single bundle despite comma in product name
      expect(res.rules).toHaveLength(1);
      expect(res.processData.step8_rules).toHaveLength(2);
    });

    it('rejects truly independent items (lift === 1.0) without floating-point false positives', () => {
      const indep: string[][] = [
        ...Array.from({ length: 21 }, () => ['A', 'B']),
        ...Array.from({ length: 9 }, () => ['A']),
        ...Array.from({ length: 49 }, () => ['B']),
        ...Array.from({ length: 21 }, () => ['C']),
      ];
      const res = runFpGrowth(indep, 0.1, 0.5)!;
      expect(res.processData.step8_rules).toEqual([]);
      expect(res.rules).toEqual([]);
    });

    it('returns null on invalid or out-of-range thresholds', () => {
      expect(runFpGrowth(transactions, NaN, 0.5)).toBeNull();
      expect(runFpGrowth(transactions, 0, 0.5)).toBeNull();
      expect(runFpGrowth(transactions, 1.5, 0.5)).toBeNull();
      expect(runFpGrowth(transactions, 0.1, -0.1)).toBeNull();
      expect(runFpGrowth(transactions, 0.1, 1.2)).toBeNull();
    });

    it('handles Object.prototype key names safely via Map without crashing or NaN metrics', () => {
      const protoTxns: string[][] = [
        ['constructor', 'toString', 'hasOwnProperty'],
        ['constructor', 'toString', 'hasOwnProperty'],
        ['constructor', 'toString', 'hasOwnProperty'],
        ['__proto__'],
      ];
      const res = runFpGrowth(protoTxns, 0.5, 0.5)!;
      expect(res).not.toBeNull();
      expect(res.rules.length).toBeGreaterThan(0);
      for (const rule of res.rules) {
        expect(Number.isFinite(rule.support)).toBe(true);
        expect(Number.isFinite(rule.confidence)).toBe(true);
        expect(Number.isFinite(rule.lift)).toBe(true);
      }
    });
  });
});
