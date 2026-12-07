import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException } from '@nestjs/common';

import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { SupabaseService } from '../../config/supabase.config';
import { ShippingService } from '../shipping/shipping.service';
import { PaymentService } from '../payment/payment.service';

// Mock promo.util — restorePromoUsage is fire-and-forget
jest.mock('../../common/utils/promo.util', () => ({
  restorePromoUsage: jest.fn().mockResolvedValue(undefined),
}));

// Mock crypto.randomBytes used in checkout for invoice number
jest.mock('crypto', () => ({
  randomBytes: jest.fn().mockReturnValue({ toString: () => 'deadbeef' }),
}));

// ---------------------------------------------------------------------------
// Chainable Supabase mock — each call to from() returns fresh chain
// ---------------------------------------------------------------------------

interface MockChain {
  [k: string]: jest.Mock | ((val: unknown) => void);
  _resolve: (val: unknown) => void;
}

function makeChain(): MockChain {
  let _resolve: (val: unknown) => void;
  const pending = new Promise((res) => { _resolve = res; });

  const self: Record<string, unknown> = {};
  const methods = [
    'from', 'select', 'insert', 'delete', 'update',
    'eq', 'neq', 'in', 'not', 'ilike', 'gte', 'lte', 'lt',
    'order', 'limit', 'maybeSingle',
  ];
  for (const m of methods) {
    self[m] = jest.fn().mockReturnValue(self);
  }
  // single() is the terminal — returns pending promise controlled by _resolve
  self['single'] = jest.fn().mockReturnValue(pending);
  // Make chain thenable so `await chain` works (for queries without .single())
  self['then'] = (onfulfilled: (v: unknown) => unknown, onrejected?: (e: unknown) => unknown) =>
    pending.then(onfulfilled, onrejected);
  self['_resolve'] = _resolve!;

  return self as unknown as MockChain;
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('OrdersService', () => {
  let service: OrdersService;
  let chains: MockChain[];
  let mockShippingService: { getRates: jest.Mock };
  let mockPaymentService: { cancelMidtransTransaction: jest.Mock };
  let rpcMock: jest.Mock;

  beforeEach(async () => {
    chains = [];
    rpcMock = jest.fn().mockImplementation((name: string) => {
      if (name === 'reserve_stock') return { data: true, error: null };
      if (name === 'restore_stock') return { data: null, error: null };
      // Default for claim_promo_if_available and others
      return { data: null, error: null };
    });

    const mockSupabase = {
      adminClient: new Proxy({} as Record<string, unknown>, {
        get: (_t, prop: string) => {
          if (prop === 'from') {
            return (...args: unknown[]) => {
              const c = makeChain();
              c.from(args[0]);
              chains.push(c);
              return c;
            };
          }
          if (prop === 'rpc') return rpcMock;
          return undefined;
        },
      }),
    };

    mockShippingService = { getRates: jest.fn() };
    mockPaymentService = { cancelMidtransTransaction: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: SupabaseService, useValue: mockSupabase },
        { provide: ShippingService, useValue: mockShippingService },
        { provide: PaymentService, useValue: mockPaymentService },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  /** Helper: resolve chain N (0-based) with given value */
  function resolveChain(index: number, value: unknown) {
    chains[index]._resolve(value);
  }

  // =========================================================================
  // checkout
  // =========================================================================
  describe('checkout', () => {
    it('throws when cart fetch errors', async () => {
      const p = service.checkout('user1');
      // chain 0 = cart_items select
      await tick();
      resolveChain(0, { data: null, error: { message: 'db fail' } });
      await expect(p).rejects.toThrow('Gagal memuat keranjang');
    });

    it('throws when cart is empty', async () => {
      const p = service.checkout('user1');
      await tick();
      resolveChain(0, { data: [], error: null });
      await expect(p).rejects.toThrow('Keranjang Anda kosong');
    });

    it('throws on insufficient stock', async () => {
      const cartItems = [{
        id: 'ci1', qty: 5, variant_id: 'v1',
        produk_varian: { price: 110000, ukuran: '500gr', img: '/img.jpg', stok: 2, produk: { nama_produk: 'Nastar Classic' } },
      }];
      const p = service.checkout('user1');
      await tick();
      resolveChain(0, { data: cartItems, error: null });
      await expect(p).rejects.toThrow(/Stok.*tidak mencukupi/);
    });

    it('creates order successfully without promo', async () => {
      const cartItems = [{
        id: 'ci1', qty: 2, variant_id: 'v1',
        produk_varian: { price: 75000, ukuran: '300gr', img: '/img.jpg', stok: 10, produk: { nama_produk: 'Kastengel Keju' } },
      }];

      const p = service.checkout('user1');
      await tick();
      // chain 0 = cart_items
      resolveChain(0, { data: cartItems, error: null });
      await tick();
      // chain 1 = orders insert -> .single()
      resolveChain(1, { data: { id: 'order-1' }, error: null });
      await tick();
      // chain 2 = order_items insert (no .single(), resolves from 'then')
      resolveChain(2, { error: null });
      await tick();
      // chain 3 = cart_items delete
      resolveChain(3, { error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.order_id).toBe('order-1');
    });

    it('creates order with promo code', async () => {
      const cartItems = [{
        id: 'ci1', qty: 1, variant_id: 'v1',
        produk_varian: { price: 85000, ukuran: '500gr', img: null, stok: 5, produk: { nama_produk: 'Lidah Kucing' } },
      }];

      rpcMock.mockImplementation((name: string) => {
        if (name === 'reserve_stock') return { data: true, error: null };
        if (name === 'claim_promo_if_available') return { data: [{ discount_amount: 10000 }], error: null };
        return { data: null, error: null };
      });

      const p = service.checkout('user1', 'DISKON10');
      await tick();
      resolveChain(0, { data: cartItems, error: null });
      await tick();
      resolveChain(1, { data: { id: 'order-promo' }, error: null });
      await tick();
      resolveChain(2, { error: null });
      await tick();
      resolveChain(3, { error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.order_id).toBe('order-promo');
    });

    it('throws when promo claim RPC fails', async () => {
      const cartItems = [{
        id: 'ci1', qty: 1, variant_id: 'v1',
        produk_varian: { price: 85000, ukuran: '500gr', img: null, stok: 5, produk: { nama_produk: 'Lidah Kucing' } },
      }];

      rpcMock.mockImplementation((name: string) => {
        if (name === 'reserve_stock') return { data: true, error: null };
        if (name === 'claim_promo_if_available') return { data: null, error: { message: 'rpc fail' } };
        return { data: null, error: null };
      });

      const p = service.checkout('user1', 'BADCODE');
      await tick();
      resolveChain(0, { data: cartItems, error: null });
      await expect(p).rejects.toThrow('Gagal memvalidasi promo');
      expect(rpcMock).toHaveBeenCalledWith('restore_stock', { p_variant_id: 'v1', p_qty: 1 });
    });

    it('rolls back order, stock, and promo when order_items insert fails', async () => {
      const cartItems = [{
        id: 'ci1', qty: 1, variant_id: 'v1',
        produk_varian: { price: 60000, ukuran: '300gr', img: '/img.jpg', stok: 3, produk: { nama_produk: 'Putri Salju' } },
      }];

      const p = service.checkout('user1');
      await tick();
      resolveChain(0, { data: cartItems, error: null });
      await tick();
      resolveChain(1, { data: { id: 'order-rollback' }, error: null });
      await tick();
      // order_items insert fails
      resolveChain(2, { error: { message: 'insert fail' } });
      await tick();
      // delete rollback chain
      resolveChain(3, { error: null });

      await expect(p).rejects.toThrow('Gagal memproses item pesanan');
      expect(rpcMock).toHaveBeenCalledWith('restore_stock', { p_variant_id: 'v1', p_qty: 1 });
    });

    it('trims promoCode before claim_promo_if_available and ignores whitespace-only promoCode', async () => {
      const cartItems = [{
        id: 'ci1', qty: 1, variant_id: 'v1',
        produk_varian: { price: 100000, ukuran: '500gr', img: null, stok: 5, produk: { nama_produk: 'Nastar' } },
      }];

      rpcMock.mockImplementation((name: string) => {
        if (name === 'reserve_stock') return { data: true, error: null };
        if (name === 'claim_promo_if_available') return { data: [{ discount_amount: 12345.6 }], error: null };
        return { data: null, error: null };
      });

      const p = service.checkout('user1', '  diskon10  ');
      await tick();
      resolveChain(0, { data: cartItems, error: null });
      await tick();
      resolveChain(1, { data: { id: 'order-trimmed' }, error: null });
      await tick();
      resolveChain(2, { error: null });
      await tick();
      resolveChain(3, { error: null });

      const result = await p;
      expect(result.order_id).toBe('order-trimmed');
      expect(rpcMock).toHaveBeenCalledWith('claim_promo_if_available', {
        p_promo_code: 'DISKON10',
        p_subtotal: 100000,
      });
      // Discount rounded to integer 12346 and grand_total = 87654
      expect(chains[1].insert).toHaveBeenCalledWith(expect.objectContaining({
        discount: 12346,
        grand_total: 87654,
        promo_code: 'DISKON10',
      }));

      // Whitespace-only promoCode treated as unset (no RPC call)
      chains.length = 0;
      rpcMock.mockClear();
      const p2 = service.checkout('user1', '   ');
      await tick();
      resolveChain(0, { data: cartItems, error: null });
      await tick();
      resolveChain(1, { data: { id: 'order-no-promo' }, error: null });
      await tick();
      resolveChain(2, { error: null });
      await tick();
      resolveChain(3, { error: null });
      await p2;
      expect(rpcMock).not.toHaveBeenCalledWith('claim_promo_if_available', expect.anything());
    });

    it('continues restoring remaining items when one rollback restore_stock RPC rejects', async () => {
      const cartItems = [
        {
          id: 'ci1', qty: 1, variant_id: 'v1',
          produk_varian: { price: 50000, ukuran: '300gr', img: null, stok: 5, produk: { nama_produk: 'Nastar' } },
        },
        {
          id: 'ci2', qty: 2, variant_id: 'v2',
          produk_varian: { price: 60000, ukuran: '500gr', img: null, stok: 5, produk: { nama_produk: 'Kastengel' } },
        },
        {
          id: 'ci3', qty: 1, variant_id: 'v3',
          produk_varian: { price: 70000, ukuran: '500gr', img: null, stok: 5, produk: { nama_produk: 'Putri Salju' } },
        },
      ];

      rpcMock.mockImplementation((name: string, params: { p_variant_id?: string }) => {
        if (name === 'reserve_stock') {
          if (params.p_variant_id === 'v3') return { data: false, error: null };
          return { data: true, error: null };
        }
        if (name === 'restore_stock') {
          if (params.p_variant_id === 'v1') return Promise.reject(new Error('transient RPC failure'));
          return Promise.resolve({ data: null, error: null });
        }
        return { data: null, error: null };
      });

      const p = service.checkout('user1');
      await tick();
      resolveChain(0, { data: cartItems, error: null });

      await expect(p).rejects.toThrow(/habis saat proses checkout/);
      expect(rpcMock).toHaveBeenCalledWith('restore_stock', { p_variant_id: 'v1', p_qty: 1 });
      expect(rpcMock).toHaveBeenCalledWith('restore_stock', { p_variant_id: 'v2', p_qty: 2 });
    });
  });

  // =========================================================================
  // validatePromo
  // =========================================================================
  describe('validatePromo', () => {
    it('throws when code is empty', async () => {
      await expect(service.validatePromo('   ', 100000)).rejects.toThrow(BadRequestException);
    });

    it('rounds percentage discount to integer and respects max_discount', async () => {
      const p = service.validatePromo('hemat15', 33333);
      await tick();
      resolveChain(0, {
        data: {
          code: 'HEMAT15',
          discount_type: 'percentage',
          discount_value: 15,
          max_discount: 50000,
          min_order_value: 10000,
          usage_limit: 10,
          used_count: 2,
          is_active: true,
          start_date: null,
          end_date: null,
        },
        error: null,
      });
      const res = await p;
      // 33333 * 0.15 = 4999.95 -> rounded to integer 5000
      expect(res.discount_amount).toBe(5000);
      expect(Number.isInteger(res.discount_amount)).toBe(true);
    });

    it('clamps nominal discount so it never exceeds subtotal', async () => {
      const p = service.validatePromo('FLAT50K', 30000);
      await tick();
      resolveChain(0, {
        data: {
          code: 'FLAT50K',
          discount_type: 'nominal',
          discount_value: 50000,
          max_discount: null,
          min_order_value: 0,
          usage_limit: null,
          used_count: 0,
          is_active: true,
          start_date: null,
          end_date: null,
        },
        error: null,
      });
      const res = await p;
      expect(res.discount_amount).toBe(30000);
    });

    it('rejects overly long promo code (>50 chars) and non-finite subtotal via controller', async () => {
      const controller = new OrdersController(service);
      await expect(controller.validatePromo('', '10000')).rejects.toThrow(BadRequestException);
      await expect(controller.validatePromo('A'.repeat(51), '10000')).rejects.toThrow(BadRequestException);
      await expect(controller.validatePromo('HEMAT', 'NaN')).rejects.toThrow(BadRequestException);
      await expect(controller.validatePromo('HEMAT', 'Infinity')).rejects.toThrow(BadRequestException);
      await expect(controller.validatePromo('HEMAT', '-5000')).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // finalizeOrder
  // =========================================================================
  describe('finalizeOrder', () => {
    const payload = {
      customerName: 'Budi',
      customerPhone: '081234567890',
      shippingAddress: 'Jl. Merdeka 1',
      shippingCity: 'Surabaya',
      shippingPostalCode: '60111',
      shippingCourier: 'JNE REG',
      shippingCost: 15000,
      shippingAreaId: 'AREA123',
      customerNote: 'hati-hati pecah belah',
    };

    it('throws when order not found', async () => {
      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: null, error: { message: 'not found' } });
      await expect(p).rejects.toThrow('Pesanan tidak ditemukan');
    });

    it('throws when user does not own the order', async () => {
      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'other', status: 'draft', subtotal: 50000, discount: 0 }, error: null });
      await expect(p).rejects.toThrow('Akses ditolak');
    });

    it('throws when order is already paid or terminal', async () => {
      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'paid', subtotal: 50000, discount: 0 }, error: null });
      await expect(p).rejects.toThrow('Pesanan sudah diproses');
    });

    it('re-finalizes pending order successfully when retrying payment', async () => {
      mockShippingService.getRates.mockResolvedValue({
        data: [{ id: 'jne-reg', name: 'JNE REG', cost: 15000 }],
      });

      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'pending', subtotal: 50000, discount: 0 }, error: null });
      await tick();
      resolveChain(1, {
        data: [{ qty: 1, variant_id: 'v1', produk_varian: { berat: 340, tinggi: 7, diameter: 9 } }],
        error: null,
      });
      await tick();
      resolveChain(2, {
        data: { id: 'o1', status: 'pending', grand_total: 65000, shipping_cost: 15000, shipping_courier: 'JNE REG' },
        error: null,
      });
      await tick();
      resolveChain(3, { error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.order.status).toBe('pending');
    });

    it('finalizes order successfully with verified shipping', async () => {
      mockShippingService.getRates.mockResolvedValue({
        data: [
          { id: 'jne-reg', name: 'JNE REG', cost: 15000 },
          { id: 'jnt-reg', name: 'J&T REG', cost: 18000 },
        ],
      });

      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      // chain 0: order fetch
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'draft', subtotal: 50000, discount: 5000 }, error: null });
      await tick();
      // chain 1: order_items fetch (no .single())
      resolveChain(1, {
        data: [{ qty: 2, variant_id: 'v1', produk_varian: { berat: 340, tinggi: 7, diameter: 9 } }],
        error: null,
      });
      await tick();
      // chain 2: order update
      resolveChain(2, {
        data: { id: 'o1', status: 'pending', grand_total: 60000, shipping_cost: 15000, shipping_courier: 'JNE REG' },
        error: null,
      });
      await tick();
      // chain 3: user update (no .single())
      resolveChain(3, { error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.order.status).toBe('pending');
    });

    it('throws on shipping cost mismatch', async () => {
      mockShippingService.getRates.mockResolvedValue({
        data: [{ id: 'jne-reg', name: 'JNE REG', cost: 25000 }],
      });

      const p = service.finalizeOrder('o1', 'u1', { ...payload, shippingCost: 15000 });
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'draft', subtotal: 50000, discount: 0 }, error: null });
      await tick();
      resolveChain(1, {
        data: [{ qty: 1, variant_id: 'v1', produk_varian: { berat: 340, tinggi: 7, diameter: 9 } }],
        error: null,
      });
      await expect(p).rejects.toThrow(/Harga ongkir tidak sesuai/);
    });

    it('throws when courier not found in rates', async () => {
      mockShippingService.getRates.mockResolvedValue({
        data: [{ id: 'sicepat-reg', name: 'SiCepat REG', cost: 12000 }],
      });

      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'draft', subtotal: 50000, discount: 0 }, error: null });
      await tick();
      resolveChain(1, {
        data: [{ qty: 1, variant_id: 'v1', produk_varian: { berat: 340, tinggi: 7, diameter: 9 } }],
        error: null,
      });
      await expect(p).rejects.toThrow(/Kurir.*tidak tersedia/);
    });

    it('throws when no shipping rates returned', async () => {
      mockShippingService.getRates.mockResolvedValue({ data: [] });

      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'draft', subtotal: 50000, discount: 0 }, error: null });
      await tick();
      resolveChain(1, {
        data: [{ qty: 1, variant_id: 'v1', produk_varian: { berat: 340, tinggi: 7, diameter: 9 } }],
        error: null,
      });
      await expect(p).rejects.toThrow(/Gagal memverifikasi ongkos kirim/);
    });

    it('uses actual variant.diameter when > 0 for parcel dimensions', async () => {
      mockShippingService.getRates.mockResolvedValue({
        data: [{ id: 'jne-reg', name: 'JNE REG', cost: 15000 }],
      });

      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'draft', subtotal: 50000, discount: 0, grand_total: 50000 }, error: null });
      await tick();
      // Single jar with diameter 14 -> cellSize = 15, length = 19, width = 19
      resolveChain(1, {
        data: [{ qty: 1, variant_id: 'v1', produk_varian: { berat: 500, tinggi: 10, diameter: 14 } }],
        error: null,
      });
      await tick();
      resolveChain(2, {
        data: { id: 'o1', status: 'pending', grand_total: 65000, shipping_cost: 15000, shipping_courier: 'JNE REG' },
        error: null,
      });
      await tick();
      resolveChain(3, { error: null });

      await p;
      // getRates(dest, weight=630, length=19, width=19, height=14, itemValue=50000)
      expect(mockShippingService.getRates).toHaveBeenCalledWith('AREA123', 630, 19, 19, 14, 50000);
    });

    it('throws ConflictException when order status changed concurrently during finalizeOrder', async () => {
      mockShippingService.getRates.mockResolvedValue({
        data: [{ id: 'jne-reg', name: 'JNE REG', cost: 15000 }],
      });

      const p = service.finalizeOrder('o1', 'u1', payload);
      await tick();
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'draft', subtotal: 50000, discount: 0, grand_total: 50000 }, error: null });
      await tick();
      resolveChain(1, {
        data: [{ qty: 1, variant_id: 'v1', produk_varian: { berat: 340, tinggi: 7, diameter: 9 } }],
        error: null,
      });
      await tick();
      // Conditional .in('status', ['draft', 'pending']) matched 0 rows (order was cancelled concurrently)
      resolveChain(2, { data: null, error: null });

      await expect(p).rejects.toThrow(ConflictException);
      expect(chains[2].in).toHaveBeenCalledWith('status', ['draft', 'pending']);
    });

    it('cancels stale Midtrans transaction when re-finalizing pending order with changed grand_total', async () => {
      mockShippingService.getRates.mockResolvedValue({
        data: [{ id: 'jne-reg', name: 'JNE REG', cost: 20000 }],
      });

      const p = service.finalizeOrder('o1', 'u1', { ...payload, shippingCost: 20000 });
      await tick();
      // Previously grand_total was 65000 (shipping 15000); now becomes 70000 (shipping 20000)
      resolveChain(0, { data: { id: 'o1', user_id: 'u1', status: 'pending', subtotal: 50000, discount: 0, grand_total: 65000 }, error: null });
      await tick();
      resolveChain(1, {
        data: [{ qty: 1, variant_id: 'v1', produk_varian: { berat: 340, tinggi: 7, diameter: 9 } }],
        error: null,
      });
      await tick();
      resolveChain(2, {
        data: { id: 'o1', status: 'pending', grand_total: 70000, shipping_cost: 20000, shipping_courier: 'JNE REG' },
        error: null,
      });
      await tick();
      resolveChain(3, { error: null });

      await p;
      expect(mockPaymentService.cancelMidtransTransaction).toHaveBeenCalledWith('o1');
    });
  });

  // =========================================================================
  // cancelOrderByCustomer
  // =========================================================================
  describe('cancelOrderByCustomer', () => {
    it('throws when order not found', async () => {
      const p = service.cancelOrderByCustomer('o1', 'u1');
      await tick();
      resolveChain(0, { data: null, error: { message: 'not found' } });
      await expect(p).rejects.toThrow('Pesanan tidak ditemukan');
    });

    it('throws when user does not own the order', async () => {
      const p = service.cancelOrderByCustomer('o1', 'u1');
      await tick();
      resolveChain(0, { data: { id: 'o1', status: 'draft', user_id: 'other', promo_code: null, discount: 0 }, error: null });
      await expect(p).rejects.toThrow('Akses ditolak');
    });

    it('cancels draft order directly', async () => {
      const p = service.cancelOrderByCustomer('o1', 'u1');
      await tick();
      resolveChain(0, { data: { id: 'o1', status: 'draft', user_id: 'u1', promo_code: null, discount: 0 }, error: null });
      await tick();
      // chain 1: update to cancelled
      resolveChain(1, { data: { id: 'o1', status: 'cancelled' }, error: null });
      await tick();
      // chain 2: order_items select for stock restore
      resolveChain(2, { data: [], error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.order.status).toBe('cancelled');
      expect(result.message).toContain('berhasil dibatalkan');
    });

    it('cancels pending order directly', async () => {
      const p = service.cancelOrderByCustomer('o1', 'u1');
      await tick();
      resolveChain(0, { data: { id: 'o1', status: 'pending', user_id: 'u1', promo_code: 'HEMAT', discount: 5000 }, error: null });
      await tick();
      resolveChain(1, { data: { id: 'o1', status: 'cancelled' }, error: null });
      await tick();
      // chain 2: order_items select for stock restore
      resolveChain(2, { data: [], error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.order.status).toBe('cancelled');
    });

    it('requests cancellation for paid order', async () => {
      const p = service.cancelOrderByCustomer('o1', 'u1');
      await tick();
      resolveChain(0, { data: { id: 'o1', status: 'paid', user_id: 'u1', promo_code: null, discount: 0 }, error: null });
      await tick();
      resolveChain(1, { data: { id: 'o1', status: 'cancel_requested' }, error: null });

      const result = await p;
      expect(result.success).toBe(true);
      expect(result.order.status).toBe('cancel_requested');
      expect(result.message).toContain('admin');
    });

    it('throws for non-cancellable statuses', async () => {
      for (const status of ['shipped', 'delivered', 'cancelled']) {
        // Reset chains for each iteration
        chains.length = 0;

        const p = service.cancelOrderByCustomer('o1', 'u1');
        await tick();
        resolveChain(0, { data: { id: 'o1', status, user_id: 'u1', promo_code: null, discount: 0 }, error: null });
        await expect(p).rejects.toThrow(/tidak dapat dibatalkan/);
      }
    });

    it('restores promo usage when cancelling order with promo', async () => {
      const { restorePromoUsage } = require('../../common/utils/promo.util');

      const p = service.cancelOrderByCustomer('o1', 'u1');
      await tick();
      resolveChain(0, { data: { id: 'o1', status: 'draft', user_id: 'u1', promo_code: 'HEMAT20', discount: 10000 }, error: null });
      await tick();
      resolveChain(1, { data: { id: 'o1', status: 'cancelled' }, error: null });
      await tick();
      // chain 2: order_items select for stock restore
      resolveChain(2, { data: [], error: null });

      await p;
      expect(restorePromoUsage).toHaveBeenCalledWith(expect.anything(), 'HEMAT20');
    });

    it('skips null variant_id when restoring stock on customer cancel', async () => {
      const p = service.cancelOrderByCustomer('o1', 'u1');
      await tick();
      resolveChain(0, { data: { id: 'o1', status: 'pending', user_id: 'u1', promo_code: null, discount: 0 }, error: null });
      await tick();
      resolveChain(1, { data: { id: 'o1', status: 'cancelled' }, error: null });
      await tick();
      resolveChain(2, {
        data: [
          { variant_id: null, qty: 2 },
          { variant_id: 'v-valid', qty: 3 },
        ],
        error: null,
      });

      await p;
      expect(rpcMock).toHaveBeenCalledTimes(1);
      expect(rpcMock).toHaveBeenCalledWith('restore_stock', { p_variant_id: 'v-valid', p_qty: 3 });
      expect(mockPaymentService.cancelMidtransTransaction).toHaveBeenCalledWith('o1');
    });
  });

  // =========================================================================
  // cleanupExpiredDraftOrders
  // =========================================================================
  describe('cleanupExpiredDraftOrders', () => {
    it('returns cleaned 0 when no expired drafts exist', async () => {
      const p = service.cleanupExpiredDraftOrders(30);
      await tick();
      resolveChain(0, { data: [], error: null });
      const result = await p;
      expect(result).toEqual({ cleaned: 0 });
    });

    it('cancels expired draft orders and restores stock and promo', async () => {
      const { restorePromoUsage } = require('../../common/utils/promo.util');

      const p = service.cleanupExpiredDraftOrders(30);
      await tick();
      // chain 0: expired drafts query
      resolveChain(0, {
        data: [{ id: 'draft-1', promo_code: 'HEMAT20', discount: 10000 }],
        error: null,
      });
      await tick();
      // chain 1: atomic draft -> cancelled update
      resolveChain(1, { data: { id: 'draft-1' }, error: null });
      await tick();
      // chain 2: order_items select
      resolveChain(2, { data: [{ variant_id: 'v1', qty: 3 }], error: null });

      const result = await p;
      expect(result).toEqual({ cleaned: 1 });
      expect(rpcMock).toHaveBeenCalledWith('restore_stock', { p_variant_id: 'v1', p_qty: 3 });
      expect(restorePromoUsage).toHaveBeenCalledWith(expect.anything(), 'HEMAT20');
    });

    it('skips overlapping cleanup tick while previous run is still in progress', async () => {
      const p1 = service.cleanupExpiredDraftOrders(30);
      await tick();
      // Second overlapping call while chain 0 of p1 is still pending
      const res2 = await service.cleanupExpiredDraftOrders(30);
      expect(res2).toEqual({ cleaned: 0 });
      expect(chains).toHaveLength(1);

      resolveChain(0, { data: [], error: null });
      expect(await p1).toEqual({ cleaned: 0 });
    });
  });
});

/** Flush microtask queue */
function tick() {
  return new Promise((r) => setImmediate(r));
}
