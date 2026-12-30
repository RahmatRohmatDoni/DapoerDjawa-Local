export interface SeedShippingArea {
  id: string;
  name: string;
  city: string;
  province: string;
  postal_code: string;
  zone:
    | 'balikpapan_local'
    | 'kalimantan'
    | 'jawa'
    | 'sumatera'
    | 'bali_nusa'
    | 'sulawesi'
    | 'maluku_papua';
  label: string;
}

export const SHIPPING_AREAS_SEED: SeedShippingArea[] = [
  // Balikpapan (semua 6 kecamatan — origin store: Balikpapan Selatan)
  { id: 'IDNP15IDNC19IDND1519IDZ76114', name: 'Balikpapan Selatan', city: 'Kota Balikpapan', province: 'Kalimantan Timur', postal_code: '76114', zone: 'balikpapan_local', label: 'Balikpapan Selatan, Kota Balikpapan, Kalimantan Timur 76114' },
  { id: 'IDNP15IDNC20IDND02', name: 'Balikpapan Kota', city: 'Kota Balikpapan', province: 'Kalimantan Timur', postal_code: '76111', zone: 'balikpapan_local', label: 'Balikpapan Kota, Kota Balikpapan, Kalimantan Timur 76111' },
  { id: 'IDNP15IDNC20IDND03', name: 'Balikpapan Tengah', city: 'Kota Balikpapan', province: 'Kalimantan Timur', postal_code: '76121', zone: 'balikpapan_local', label: 'Balikpapan Tengah, Kota Balikpapan, Kalimantan Timur 76121' },
  { id: 'IDNP15IDNC20IDND04', name: 'Balikpapan Utara', city: 'Kota Balikpapan', province: 'Kalimantan Timur', postal_code: '76125', zone: 'balikpapan_local', label: 'Balikpapan Utara, Kota Balikpapan, Kalimantan Timur 76125' },
  { id: 'IDNP15IDNC20IDND05', name: 'Balikpapan Barat', city: 'Kota Balikpapan', province: 'Kalimantan Timur', postal_code: '76131', zone: 'balikpapan_local', label: 'Balikpapan Barat, Kota Balikpapan, Kalimantan Timur 76131' },
  { id: 'IDNP15IDNC20IDND06', name: 'Balikpapan Timur', city: 'Kota Balikpapan', province: 'Kalimantan Timur', postal_code: '76116', zone: 'balikpapan_local', label: 'Balikpapan Timur, Kota Balikpapan, Kalimantan Timur 76116' },

  // Kalimantan Timur & Kalimantan lainnya
  { id: 'IDNP15IDNC21IDND01', name: 'Samarinda Kota', city: 'Kota Samarinda', province: 'Kalimantan Timur', postal_code: '75111', zone: 'kalimantan', label: 'Samarinda Kota, Kota Samarinda, Kalimantan Timur 75111' },
  { id: 'IDNP15IDNC21IDND02', name: 'Samarinda Ulu', city: 'Kota Samarinda', province: 'Kalimantan Timur', postal_code: '75123', zone: 'kalimantan', label: 'Samarinda Ulu, Kota Samarinda, Kalimantan Timur 75123' },
  { id: 'IDNP15IDNC21IDND03', name: 'Samarinda Seberang', city: 'Kota Samarinda', province: 'Kalimantan Timur', postal_code: '75131', zone: 'kalimantan', label: 'Samarinda Seberang, Kota Samarinda, Kalimantan Timur 75131' },
  { id: 'IDNP15IDNC21IDND04', name: 'Sungai Kunjang', city: 'Kota Samarinda', province: 'Kalimantan Timur', postal_code: '75126', zone: 'kalimantan', label: 'Sungai Kunjang, Kota Samarinda, Kalimantan Timur 75126' },
  { id: 'IDNP15IDNC22IDND01', name: 'Bontang Utara', city: 'Kota Bontang', province: 'Kalimantan Timur', postal_code: '75311', zone: 'kalimantan', label: 'Bontang Utara, Kota Bontang, Kalimantan Timur 75311' },
  { id: 'IDNP15IDNC22IDND02', name: 'Bontang Selatan', city: 'Kota Bontang', province: 'Kalimantan Timur', postal_code: '75325', zone: 'kalimantan', label: 'Bontang Selatan, Kota Bontang, Kalimantan Timur 75325' },
  { id: 'IDNP15IDNC23IDND01', name: 'Tenggarong', city: 'Kabupaten Kutai Kartanegara', province: 'Kalimantan Timur', postal_code: '75511', zone: 'kalimantan', label: 'Tenggarong, Kabupaten Kutai Kartanegara, Kalimantan Timur 75511' },
  { id: 'IDNP15IDNC23IDND02', name: 'Samboja', city: 'Kabupaten Kutai Kartanegara', province: 'Kalimantan Timur', postal_code: '75271', zone: 'kalimantan', label: 'Samboja, Kabupaten Kutai Kartanegara, Kalimantan Timur 75271' },
  { id: 'IDNP15IDNC24IDND01', name: 'Penajam', city: 'Kabupaten Penajam Paser Utara', province: 'Kalimantan Timur', postal_code: '76141', zone: 'kalimantan', label: 'Penajam, Kabupaten Penajam Paser Utara, Kalimantan Timur 76141' },
  { id: 'IDNP15IDNC24IDND02', name: 'Sepaku (IKN)', city: 'Kabupaten Penajam Paser Utara', province: 'Kalimantan Timur', postal_code: '76148', zone: 'kalimantan', label: 'Sepaku (IKN), Kabupaten Penajam Paser Utara, Kalimantan Timur 76148' },
  { id: 'IDNP15IDNC25IDND01', name: 'Sangatta Utara', city: 'Kabupaten Kutai Timur', province: 'Kalimantan Timur', postal_code: '75683', zone: 'kalimantan', label: 'Sangatta Utara, Kabupaten Kutai Timur, Kalimantan Timur 75683' },
  { id: 'IDNP15IDNC26IDND01', name: 'Tanjung Redeb', city: 'Kabupaten Berau', province: 'Kalimantan Timur', postal_code: '77311', zone: 'kalimantan', label: 'Tanjung Redeb, Kabupaten Berau, Kalimantan Timur 77311' },
  { id: 'IDNP16IDNC01IDND01', name: 'Tarakan Tengah', city: 'Kota Tarakan', province: 'Kalimantan Utara', postal_code: '77113', zone: 'kalimantan', label: 'Tarakan Tengah, Kota Tarakan, Kalimantan Utara 77113' },
  { id: 'IDNP14IDNC01IDND01', name: 'Banjarmasin Tengah', city: 'Kota Banjarmasin', province: 'Kalimantan Selatan', postal_code: '70111', zone: 'kalimantan', label: 'Banjarmasin Tengah, Kota Banjarmasin, Kalimantan Selatan 70111' },
  { id: 'IDNP14IDNC02IDND01', name: 'Banjarbaru Selatan', city: 'Kota Banjarbaru', province: 'Kalimantan Selatan', postal_code: '70713', zone: 'kalimantan', label: 'Banjarbaru Selatan, Kota Banjarbaru, Kalimantan Selatan 70713' },
  { id: 'IDNP13IDNC01IDND01', name: 'Jekan Raya', city: 'Kota Palangka Raya', province: 'Kalimantan Tengah', postal_code: '73112', zone: 'kalimantan', label: 'Jekan Raya, Kota Palangka Raya, Kalimantan Tengah 73112' },
  { id: 'IDNP12IDNC01IDND01', name: 'Pontianak Kota', city: 'Kota Pontianak', province: 'Kalimantan Barat', postal_code: '78116', zone: 'kalimantan', label: 'Pontianak Kota, Kota Pontianak, Kalimantan Barat 78116' },

  // DKI Jakarta & Jabodetabek
  { id: 'IDNP06IDNC01IDND01', name: 'Kebayoran Baru', city: 'Kota Jakarta Selatan', province: 'DKI Jakarta', postal_code: '12160', zone: 'jawa', label: 'Kebayoran Baru, Kota Jakarta Selatan, DKI Jakarta 12160' },
  { id: 'IDNP06IDNC01IDND02', name: 'Tebet', city: 'Kota Jakarta Selatan', province: 'DKI Jakarta', postal_code: '12810', zone: 'jawa', label: 'Tebet, Kota Jakarta Selatan, DKI Jakarta 12810' },
  { id: 'IDNP06IDNC01IDND03', name: 'Setiabudi', city: 'Kota Jakarta Selatan', province: 'DKI Jakarta', postal_code: '12910', zone: 'jawa', label: 'Setiabudi, Kota Jakarta Selatan, DKI Jakarta 12910' },
  { id: 'IDNP06IDNC02IDND01', name: 'Menteng', city: 'Kota Jakarta Pusat', province: 'DKI Jakarta', postal_code: '10310', zone: 'jawa', label: 'Menteng, Kota Jakarta Pusat, DKI Jakarta 10310' },
  { id: 'IDNP06IDNC02IDND02', name: 'Tanah Abang', city: 'Kota Jakarta Pusat', province: 'DKI Jakarta', postal_code: '10230', zone: 'jawa', label: 'Tanah Abang, Kota Jakarta Pusat, DKI Jakarta 10230' },
  { id: 'IDNP06IDNC03IDND01', name: 'Grogol Petamburan', city: 'Kota Jakarta Barat', province: 'DKI Jakarta', postal_code: '11470', zone: 'jawa', label: 'Grogol Petamburan, Kota Jakarta Barat, DKI Jakarta 11470' },
  { id: 'IDNP06IDNC04IDND01', name: 'Kelapa Gading', city: 'Kota Jakarta Utara', province: 'DKI Jakarta', postal_code: '14240', zone: 'jawa', label: 'Kelapa Gading, Kota Jakarta Utara, DKI Jakarta 14240' },
  { id: 'IDNP06IDNC05IDND01', name: 'Matraman', city: 'Kota Jakarta Timur', province: 'DKI Jakarta', postal_code: '13150', zone: 'jawa', label: 'Matraman, Kota Jakarta Timur, DKI Jakarta 13150' },
  { id: 'IDNP07IDNC01IDND01', name: 'Bogor Tengah', city: 'Kota Bogor', province: 'Jawa Barat', postal_code: '16121', zone: 'jawa', label: 'Bogor Tengah, Kota Bogor, Jawa Barat 16121' },
  { id: 'IDNP07IDNC02IDND01', name: 'Beji', city: 'Kota Depok', province: 'Jawa Barat', postal_code: '16421', zone: 'jawa', label: 'Beji, Kota Depok, Jawa Barat 16421' },
  { id: 'IDNP07IDNC03IDND01', name: 'Bekasi Selatan', city: 'Kota Bekasi', province: 'Jawa Barat', postal_code: '17141', zone: 'jawa', label: 'Bekasi Selatan, Kota Bekasi, Jawa Barat 17141' },
  { id: 'IDNP05IDNC01IDND01', name: 'Serpong', city: 'Kota Tangerang Selatan', province: 'Banten', postal_code: '15310', zone: 'jawa', label: 'Serpong, Kota Tangerang Selatan, Banten 15310' },
  { id: 'IDNP05IDNC02IDND01', name: 'Tangerang', city: 'Kota Tangerang', province: 'Banten', postal_code: '15111', zone: 'jawa', label: 'Tangerang, Kota Tangerang, Banten 15111' },

  // Jawa Barat, Jawa Tengah, DIY, Jawa Timur
  { id: 'IDNP07IDNC04IDND01', name: 'Coblong', city: 'Kota Bandung', province: 'Jawa Barat', postal_code: '40132', zone: 'jawa', label: 'Coblong, Kota Bandung, Jawa Barat 40132' },
  { id: 'IDNP07IDNC04IDND02', name: 'Bandung Wetan', city: 'Kota Bandung', province: 'Jawa Barat', postal_code: '40114', zone: 'jawa', label: 'Bandung Wetan, Kota Bandung, Jawa Barat 40114' },
  { id: 'IDNP07IDNC05IDND01', name: 'Kejaksan', city: 'Kota Cirebon', province: 'Jawa Barat', postal_code: '45123', zone: 'jawa', label: 'Kejaksan, Kota Cirebon, Jawa Barat 45123' },
  { id: 'IDNP08IDNC01IDND01', name: 'Semarang Tengah', city: 'Kota Semarang', province: 'Jawa Tengah', postal_code: '50132', zone: 'jawa', label: 'Semarang Tengah, Kota Semarang, Jawa Tengah 50132' },
  { id: 'IDNP08IDNC02IDND01', name: 'Banjarsari', city: 'Kota Surakarta', province: 'Jawa Tengah', postal_code: '57131', zone: 'jawa', label: 'Banjarsari, Kota Surakarta, Jawa Tengah 57131' },
  { id: 'IDNP09IDNC01IDND01', name: 'Gondokusuman', city: 'Kota Yogyakarta', province: 'DI Yogyakarta', postal_code: '55222', zone: 'jawa', label: 'Gondokusuman, Kota Yogyakarta, DI Yogyakarta 55222' },
  { id: 'IDNP09IDNC02IDND01', name: 'Depok', city: 'Kabupaten Sleman', province: 'DI Yogyakarta', postal_code: '55281', zone: 'jawa', label: 'Depok, Kabupaten Sleman, DI Yogyakarta 55281' },
  { id: 'IDNP10IDNC01IDND01', name: 'Gubeng', city: 'Kota Surabaya', province: 'Jawa Timur', postal_code: '60281', zone: 'jawa', label: 'Gubeng, Kota Surabaya, Jawa Timur 60281' },
  { id: 'IDNP10IDNC01IDND02', name: 'Tegalsari', city: 'Kota Surabaya', province: 'Jawa Timur', postal_code: '60262', zone: 'jawa', label: 'Tegalsari, Kota Surabaya, Jawa Timur 60262' },
  { id: 'IDNP10IDNC02IDND01', name: 'Sidoarjo', city: 'Kabupaten Sidoarjo', province: 'Jawa Timur', postal_code: '61212', zone: 'jawa', label: 'Sidoarjo, Kabupaten Sidoarjo, Jawa Timur 61212' },
  { id: 'IDNP10IDNC03IDND01', name: 'Klojen', city: 'Kota Malang', province: 'Jawa Timur', postal_code: '65111', zone: 'jawa', label: 'Klojen, Kota Malang, Jawa Timur 65111' },

  // Bali & Nusa Tenggara
  { id: 'IDNP11IDNC01IDND01', name: 'Denpasar Selatan', city: 'Kota Denpasar', province: 'Bali', postal_code: '80224', zone: 'bali_nusa', label: 'Denpasar Selatan, Kota Denpasar, Bali 80224' },
  { id: 'IDNP11IDNC02IDND01', name: 'Kuta', city: 'Kabupaten Badung', province: 'Bali', postal_code: '80361', zone: 'bali_nusa', label: 'Kuta, Kabupaten Badung, Bali 80361' },
  { id: 'IDNP17IDNC01IDND01', name: 'Mataram', city: 'Kota Mataram', province: 'Nusa Tenggara Barat', postal_code: '83126', zone: 'bali_nusa', label: 'Mataram, Kota Mataram, Nusa Tenggara Barat 83126' },

  // Sulawesi
  { id: 'IDNP18IDNC01IDND01', name: 'Panakkukang', city: 'Kota Makassar', province: 'Sulawesi Selatan', postal_code: '90231', zone: 'sulawesi', label: 'Panakkukang, Kota Makassar, Sulawesi Selatan 90231' },
  { id: 'IDNP18IDNC01IDND02', name: 'Rappocini', city: 'Kota Makassar', province: 'Sulawesi Selatan', postal_code: '90222', zone: 'sulawesi', label: 'Rappocini, Kota Makassar, Sulawesi Selatan 90222' },
  { id: 'IDNP19IDNC01IDND01', name: 'Wenang', city: 'Kota Manado', province: 'Sulawesi Utara', postal_code: '95111', zone: 'sulawesi', label: 'Wenang, Kota Manado, Sulawesi Utara 95111' },
  { id: 'IDNP20IDNC01IDND01', name: 'Palu Timur', city: 'Kota Palu', province: 'Sulawesi Tengah', postal_code: '94111', zone: 'sulawesi', label: 'Palu Timur, Kota Palu, Sulawesi Tengah 94111' },
  { id: 'IDNP21IDNC01IDND01', name: 'Mandonga', city: 'Kota Kendari', province: 'Sulawesi Tenggara', postal_code: '93111', zone: 'sulawesi', label: 'Mandonga, Kota Kendari, Sulawesi Tenggara 93111' },

  // Sumatera
  { id: 'IDNP01IDNC01IDND01', name: 'Medan Baru', city: 'Kota Medan', province: 'Sumatera Utara', postal_code: '20154', zone: 'sumatera', label: 'Medan Baru, Kota Medan, Sumatera Utara 20154' },
  { id: 'IDNP02IDNC01IDND01', name: 'Ilir Timur I', city: 'Kota Palembang', province: 'Sumatera Selatan', postal_code: '30126', zone: 'sumatera', label: 'Ilir Timur I, Kota Palembang, Sumatera Selatan 30126' },
  { id: 'IDNP03IDNC01IDND01', name: 'Sukajadi', city: 'Kota Pekanbaru', province: 'Riau', postal_code: '28121', zone: 'sumatera', label: 'Sukajadi, Kota Pekanbaru, Riau 28121' },
  { id: 'IDNP04IDNC01IDND01', name: 'Batam Kota', city: 'Kota Batam', province: 'Kepulauan Riau', postal_code: '29464', zone: 'sumatera', label: 'Batam Kota, Kota Batam, Kepulauan Riau 29464' },
  { id: 'IDNP04IDNC02IDND01', name: 'Padang Barat', city: 'Kota Padang', province: 'Sumatera Barat', postal_code: '25115', zone: 'sumatera', label: 'Padang Barat, Kota Padang, Sumatera Barat 25115' },
  { id: 'IDNP04IDNC03IDND01', name: 'Tanjung Karang Pusat', city: 'Kota Bandar Lampung', province: 'Lampung', postal_code: '35116', zone: 'sumatera', label: 'Tanjung Karang Pusat, Kota Bandar Lampung, Lampung 35116' },

  // Maluku & Papua
  { id: 'IDNP22IDNC01IDND01', name: 'Sirimau', city: 'Kota Ambon', province: 'Maluku', postal_code: '97124', zone: 'maluku_papua', label: 'Sirimau, Kota Ambon, Maluku 97124' },
  { id: 'IDNP23IDNC01IDND01', name: 'Jayapura Utara', city: 'Kota Jayapura', province: 'Papua', postal_code: '99111', zone: 'maluku_papua', label: 'Jayapura Utara, Kota Jayapura, Papua 99111' },
];
