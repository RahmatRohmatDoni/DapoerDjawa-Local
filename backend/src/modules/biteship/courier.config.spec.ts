import { getCourierCompany, getCourierType } from './courier.config';

describe('courier.config', () => {
  describe('getCourierCompany', () => {
    it.each([
      ['JNE - REG', 'jne'],
      ['JNE-REG', 'jne'],
      ['JNE REG', 'jne'],
      ['J&T Express', 'jnt'],
      ['J&T Express - EZ', 'jnt'],
      ['J & T - EZ', 'jnt'],
      ['JNT - Super', 'jnt'],
      ['J&T Cargo', 'jnt'],
      ['Si Cepat', 'sicepat'],
      ['Si Cepat - BEST', 'sicepat'],
      ['SiCepat - GOKIL', 'sicepat'],
      ['SICEPAT - SIUNT', 'sicepat'],
      ['AnterAja', 'anteraja'],
      ['Anter Aja - Next Day', 'anteraja'],
      ['AnterAja Same Day', 'anteraja'],
      ['Ninja Xpress', 'ninja'],
      ['Ninja Xpress - Standard', 'ninja'],
      ['Ninja Express - Standard', 'ninja'],
      ['Ninja Van - Express', 'ninja'],
      ['NINJA - Next Day', 'ninja'],
      ['ID Express - REG', 'ide'],
      ['Pos Indonesia - Kilat', 'pos'],
      ['TIKI - ONS', 'tiki'],
      ['Wahana', 'wahana'],
    ])('resolves "%s" -> "%s"', (input, expected) => {
      expect(getCourierCompany(input)).toBe(expected);
    });

    it('returns empty string for null or blank input', () => {
      expect(getCourierCompany(null)).toBe('');
      expect(getCourierCompany('   ')).toBe('');
    });
  });

  describe('getCourierType', () => {
    it.each([
      // JNE
      ['JNE - REG', 'reg'],
      ['JNE - Reguler', 'reg'],
      ['JNE REG', 'reg'],
      ['JNE - YES', 'yes'],
      ['JNE - Yakin Esok Sampai', 'yes'],
      ['JNE - OKE', 'oke'],
      ['JNE - Ongkos Kirim Ekonomis', 'oke'],
      ['JNE - CTC', 'ctc'],
      ['JNE - SPS', 'sps'],
      ['JNE - JTR', 'jtr'],
      ['JNE - JTR<150', 'jtr_150'],
      ['JNE - JTR>150-<250', 'jtr_150_250'],
      ['JNE - JTR>250', 'jtr_250'],
      // J&T
      ['JNT - EZ', 'ez'],
      ['jnt-reg', 'reg'],
      ['J&T Express - Regular', 'ez'],
      ['JNT - J&T Super', 'super'],
      ['JNT - Cargo', 'cargo'],
      ['J&T Cargo', 'cargo'],
      // SiCepat
      ['SICEPAT - REG', 'reg'],
      ['SiCepat - Regular', 'reg'],
      ['SICEPAT - BEST', 'best'],
      ['SiCepat - Besok Sampai Tujuan', 'best'],
      ['SICEPAT - GOKIL', 'gokil'],
      ['SICEPAT - SIUNT', 'siunt'],
      ['SiCepat - SiUntung', 'siunt'],
      ['SICEPAT - HALU', 'halu'],
      ['SiCepat - Harga Mulai Lima Ribu', 'halu'],
      ['SICEPAT - SDS', 'sds'],
      // AnterAja
      ['ANTERAJA - Regular', 'reg'],
      ['AnterAja - Reguler', 'reg'],
      ['ANTERAJA - Same Day', 'same_day'],
      ['AnterAja Same Day', 'same_day'],
      ['ANTERAJA - Next Day', 'next_day'],
      ['ANTERAJA - Economy', 'economy'],
      ['ANTERAJA - Cargo', 'cargo'],
      // Ninja Xpress
      ['NINJA - Standard', 'standard'],
      ['Ninja Xpress - Standard', 'standard'],
      ['Ninja Express - Standard', 'standard'],
      ['NINJA - Reguler', 'reg'],
      ['NINJA - Express', 'express'],
      ['NINJA - Next Day', 'next_day'],
      ['Ninja Xpress Next Day', 'next_day'],
      // Legacy couriers
      ['TIKI - ONS', 'ons'],
      ['Wahana', 'normal'],
      ['Pos Indonesia - Kilat Khusus', 'kilat_khusus'],
    ])('resolves "%s" -> "%s"', (input, expected) => {
      expect(getCourierType(input)).toBe(expected);
    });

    it('returns empty string for company-only or unrecognized service names', () => {
      expect(getCourierType(null)).toBe('');
      expect(getCourierType('')).toBe('');
      expect(getCourierType('Ninja Express')).toBe('');
      expect(getCourierType('J&T Express')).toBe('');
      expect(getCourierType('UNKNOWN - foo')).toBe('');
    });
  });
});
