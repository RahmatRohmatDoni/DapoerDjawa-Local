import { restorePromoUsage } from './promo.util';

describe('restorePromoUsage', () => {
  let supabase: any;

  beforeEach(() => {
    supabase = {
      rpc: jest.fn(),
    };
  });

  it('calls rpc with trimmed uppercase promo code on success', async () => {
    supabase.rpc.mockResolvedValue({ error: null });

    await restorePromoUsage(supabase, '  save10  ');

    expect(supabase.rpc).toHaveBeenCalledWith('decrement_promo_usage', { p_promo_code: 'SAVE10' });
  });

  it('skips rpc when promo code is empty or whitespace-only', async () => {
    await restorePromoUsage(supabase, '   ');

    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('logs but does not throw when rpc returns error', async () => {
    supabase.rpc.mockResolvedValue({ error: { message: 'rpc failed' } });

    // Should NOT throw
    await expect(restorePromoUsage(supabase, 'BAD_CODE')).resolves.toBeUndefined();
  });

  it('catches and swallows network errors', async () => {
    supabase.rpc.mockRejectedValue(new Error('network timeout'));

    await expect(restorePromoUsage(supabase, 'OFFLINE')).resolves.toBeUndefined();
  });
});
