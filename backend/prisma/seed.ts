import * as fs from 'node:fs';
import * as path from 'node:path';
import * as bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { runFpGrowth } from '../src/modules/analytics/fp-growth.engine';
import { SHIPPING_AREAS_SEED } from './shipping-areas.data';

const prisma = new PrismaClient();

const PRODUCTS_SEED = [
  {
    nama_produk: 'Nastar Classic',
    slug: 'nastar-classic',
    deskripsi:
      'Nastar lumer dengan isian selai nanas asli yang dimasak sendiri tanpa pengawet. Dibuat dari mentega pilihan, renyah di luar dan lembut di dalam. Setiap gigitan menghadirkan perpaduan gurih adonan mentega dengan manisnya selai nanas homemade. Cocok untuk sajian keluarga, hampers lebaran, atau camilan harian yang bikin nagih. Tahan 3-4 minggu di suhu ruang, lebih lama bila disimpan di kulkas. Sekali coba, pasti ketagihan.',
    p300: 70000,
    p500: 110000,
  },
  {
    nama_produk: 'Putri Salju',
    slug: 'putri-salju',
    deskripsi:
      'Kue mungil bertaburan gula halus yang lumer di mulut. Dibuat dari mentega pilihan dan tepung maizena berkualitas, menghasilkan tekstur lembut seperti salju yang mencair di lidah. Setiap butir dibentuk tangan satu per satu supaya bentuk dan kualitasnya terjaga. Rasa manisnya pas dan tidak berlebihan, cocok untuk semua usia. Favorit anak-anak dan dewasa, selalu jadi primadona di setiap momen spesial.',
    p300: 60000,
    p500: 95000,
  },
  {
    nama_produk: 'Cookies Cokelat',
    slug: 'cookies-cokelat',
    deskripsi:
      'Cookies renyah dengan cokelat bubuk pilihan yang kaya rasa. Perpaduan adonan mentega dengan cokelat bubuk menghasilkan cookies yang renyah di luar dan lembut di dalam. Rasa manisnya pas dengan sedikit pahit dari cokelat, bikin nagih dan cocok untuk semua usia. Favorit anak-anak sebagai teman susu atau camilan sekolah. Harga terjangkau, rasa tidak murahan.',
    p300: 50000,
    p500: 80000,
  },
  {
    nama_produk: 'Kastengel Keju',
    slug: 'kastengel-keju',
    deskripsi:
      'Kastengel renyah berlapis keju cheddar yang melimpah. Setiap batang dipanggang sempurna hingga kecokelatan dengan taburan keju parut di atasnya. Adonan dibuat dari campuran mentega dan keju cheddar pilihan, menghasilkan rasa gurih yang mantep dan tekstur yang ngeprul saat digigit. Kastengel favorit keluarga yang selalu habis duluan di meja tamu. Sajikan bersama teh atau kopi untuk camilan sore yang sempurna.',
    p300: 75000,
    p500: 120000,
  },
  {
    nama_produk: 'Cookies Cokelat & Vanila',
    slug: 'cookies-cokelat-vanila',
    deskripsi:
      'Perpaduan dua rasa dalam satu toples yang tidak membosankan. Cookies cokelat memberikan rasa cokelat yang mantep, sementara cookies vanila hadir dengan aroma harum dan rasa mentega yang lembut. Dua rasa yang saling melengkapi dalam satu kemasan. Pilihan cerdas buat yang suka variasi tanpa harus beli dua toples terpisah.',
    p300: 55000,
    p500: 85000,
  },
  {
    nama_produk: 'Nastar Daun',
    slug: 'nastar-daun',
    deskripsi:
      'Nastar dengan bentuk daun yang cantik, dibentuk tangan satu per satu oleh tangan terampil dari dapur kami. Isian selai nanas asli yang sama lezatnya dengan Nastar Classic. Bentuk daun yang detail menjadikan kue ini tampil elegan di meja tamu dan cocok sebagai oleh-oleh istimewa. Proses pembuatannya lebih lama karena setiap lembar daun dibentuk manual. Pilihan tepat untuk hampers dan acara spesial keluarga.',
    p300: 75000,
    p500: 115000,
  },
  {
    nama_produk: 'Nastar Keranjang',
    slug: 'nastar-keranjang',
    deskripsi:
      'Nastar unik berbentuk keranjang mungil dengan isian selai nanas yang terlihat cantik di bagian atas. Bentuknya yang terbuka membuat selai nanas terlihat jelas, menghasilkan tampilan yang menggugah selera. Rasa dan kualitas isian sama dengan Nastar Classic, hanya berbeda di bentuk yang lebih artistik. Cocok untuk yang suka tampilan berbeda dan ingin meja tamunya terlihat istimewa. Perpaduan cantik antara seni dan cita rasa.',
    p300: 65000,
    p500: 100000,
  },
  {
    nama_produk: 'Kue Kacang',
    slug: 'kue-kacang',
    deskripsi:
      'Kue kacang klasik yang renyah dengan rasa gurih kacang tanah pilihan. Resep turun-temurun dari dapur kami yang menghasilkan tekstur halus dan lumer di mulut. Setiap kue dibentuk dengan cetakan tradisional dan dipanggang hingga matang sempurna. Aroma kacangnya harum, rasanya gurih manis, dan teksturnya renyah tanpa keras. Kue nostalgia yang mengingatkan kampung halaman. Harga ramah, rasa juara.',
    p300: 50000,
    p500: 80000,
  },
  {
    nama_produk: 'Sagu Keju',
    slug: 'sagu-keju',
    deskripsi:
      'Kue sagu renyah dengan rasa keju gurih yang mantep di mulut. Dibuat dari tepung sagu pilihan dan keju cheddar parut, menghasilkan tekstur ngeprul yang khas. Ringan, renyah, dan sangat gurih. Sagu Keju DapoerDjawa punya ciri khas lumer begitu masuk mulut. Sekali coba, dijamin langsung ketagihan dan satu toples tidak akan cukup. Camilan sempurna yang cocok dinikmati kapan saja.',
    p300: 60000,
    p500: 95000,
  },
  {
    nama_produk: 'Lidah Kucing',
    slug: 'lidah-kucing',
    deskripsi:
      'Kue tipis memanjang yang renyah dan ringan dengan rasa mentega yang harum. Teksturnya renyah sempurna, langsung terasa lumer begitu menyentuh lidah. Dibuat tipis merata sehingga matangnya konsisten dari ujung ke ujung. Rasa manisnya pas dan tidak bikin eneg, cocok dinikmati berkeping-keping tanpa bosan. Teman ngopi atau minum teh yang paling pas. Satu keping tidak akan pernah cukup.',
    p300: 55000,
    p500: 85000,
  },
  {
    nama_produk: 'Semprit Bunga',
    slug: 'semprit-bunga',
    deskripsi:
      'Kue semprit berbentuk bunga cantik yang renyah dan manis. Dicetak satu per satu menggunakan cetakan khusus, menghasilkan bentuk bunga yang rapi dan konsisten. Adonan mentega yang lembut menghasilkan tekstur renyah yang langsung hancur di mulut dengan aroma yang harum. Harga paling terjangkau di DapoerDjawa, tapi rasanya tidak kalah mantep. Monggo dicoba, cocok untuk kenalan pertama dengan produk kami.',
    p300: 45000,
    p500: 70000,
  },
  {
    nama_produk: 'Semprit Panjang',
    slug: 'semprit-panjang',
    deskripsi:
      'Kue semprit bentuk panjang bergerigi yang renyah dan praktis. Bentuknya yang memanjang membuatnya mudah digenggam dan cocok sebagai teman ngopi. Resep dan rasa sama dengan Semprit Bunga, hanya berbeda bentuk. Bagi yang suka tampilan simpel dan praktis, Semprit Panjang adalah pilihan yang tepat. Harga ramah di kantong, rasa mewah di lidah. Monggo dicoba, kenalan dengan DapoerDjawa dari sini.',
    p300: 45000,
    p500: 70000,
  },
];

const BANNERS_SEED = [
  {
    title: 'Spesial Lebaran 2026',
    subtitle: 'Diskon spesial untuk semua kue kering favorit keluarga',
    image_url: '/uploads/banners/banner-1.png',
    sourceFile: 'banner 1.png',
    link_url: null,
    promo_code: 'LEBARAN26',
    cta_text: 'Belanja Sekarang',
    sort_order: 1,
    is_active: true,
  },
  {
    title: 'Gong Xi Fa Cai 2026',
    subtitle: 'Rayakan Imlek dengan kue kering pilihan terbaik',
    image_url: '/uploads/banners/banner-2.png',
    sourceFile: 'banner 2.png',
    link_url: null,
    promo_code: 'IMLEK26',
    cta_text: 'Belanja Sekarang',
    sort_order: 2,
    is_active: true,
  },
  {
    title: 'Selamat Natal & Tahun Baru',
    subtitle: 'Hadirkan kehangatan di momen bersama keluarga',
    image_url: '/uploads/banners/banner-3.png',
    sourceFile: 'banner 3.png',
    link_url: null,
    promo_code: 'NATAL26',
    cta_text: 'Belanja Sekarang',
    sort_order: 3,
    is_active: true,
  },
  {
    title: 'Hampers Spesial',
    subtitle: 'Paket hadiah istimewa untuk orang tersayang',
    image_url: '/uploads/banners/banner-4.png',
    sourceFile: 'banner 4.png',
    link_url: null,
    promo_code: 'HAMPERS26',
    cta_text: 'Pesan Hampers',
    sort_order: 4,
    is_active: true,
  },
  {
    title: 'Dapoer Djawa',
    subtitle: 'Kue kering homemade premium dari Balikpapan',
    image_url: '/uploads/banners/banner-5.png',
    sourceFile: 'banner 5.png',
    link_url: null,
    promo_code: null,
    cta_text: 'Belanja Sekarang',
    sort_order: 5,
    is_active: true,
  },
];

const PROMOS_SEED = [
  {
    code: 'LEBARAN26',
    discount_type: 'percentage',
    discount_value: 15,
    max_discount: null,
    min_order_value: 100000,
    usage_limit: 50,
    used_count: 0,
    is_active: true,
    start_date: new Date('2025-01-01T00:00:00+08:00'),
    end_date: null,
  },
  {
    code: 'IMLEK26',
    discount_type: 'percentage',
    discount_value: 10,
    max_discount: null,
    min_order_value: 100000,
    usage_limit: 50,
    used_count: 0,
    is_active: true,
    start_date: new Date('2025-01-01T00:00:00+08:00'),
    end_date: null,
  },
  {
    code: 'NATAL26',
    discount_type: 'nominal',
    discount_value: 15000,
    max_discount: null,
    min_order_value: 150000,
    usage_limit: 50,
    used_count: 0,
    is_active: true,
    start_date: new Date('2025-01-01T00:00:00+08:00'),
    end_date: null,
  },
  {
    code: 'HAMPERS26',
    discount_type: 'percentage',
    discount_value: 20,
    max_discount: null,
    min_order_value: 200000,
    usage_limit: 30,
    used_count: 0,
    is_active: true,
    start_date: new Date('2025-01-01T00:00:00+08:00'),
    end_date: null,
  },
];

function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const clean = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const headers = rows[0] || [];
  return rows
    .slice(1)
    .filter((r) => r.some((cell) => cell.trim() !== ''))
    .map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h.trim()] = (r[idx] ?? '').trim();
      });
      return obj;
    });
}

function copyLocalMediaAssets(backendRoot: string): void {
  const repoRoot = path.resolve(backendRoot, '..');
  const srcProduk = path.join(repoRoot, 'frontend', 'public', 'foto', 'produk');
  const srcBanner = path.join(repoRoot, 'frontend', 'public', 'foto', 'banner');
  const dstProduk = path.join(backendRoot, 'uploads', 'foto-produk');
  const dstBanner = path.join(backendRoot, 'uploads', 'banners');

  fs.mkdirSync(dstProduk, { recursive: true });
  fs.mkdirSync(dstBanner, { recursive: true });

  if (fs.existsSync(srcProduk)) {
    for (const file of fs.readdirSync(srcProduk)) {
      const src = path.join(srcProduk, file);
      if (fs.statSync(src).isFile()) {
        fs.copyFileSync(src, path.join(dstProduk, file));
      }
    }
  }

  if (fs.existsSync(srcBanner)) {
    for (const banner of BANNERS_SEED) {
      const src = path.join(srcBanner, banner.sourceFile);
      const targetName = path.basename(banner.image_url);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(dstBanner, targetName));
      }
    }
  }
}

async function main() {
  const backendRoot = path.resolve(__dirname, '..');
  console.log('[seed] Menyalin aset foto produk & banner ke backend/uploads...');
  copyLocalMediaAssets(backendRoot);

  console.log('[seed] Membuat akun awal (user, admin, owner, historical)...');
  const now = new Date();
  const [ownerHash, adminHash, userHash, histHash] = await Promise.all([
    bcrypt.hash('owner123', 10),
    bcrypt.hash('admin123', 10),
    bcrypt.hash('mamatkeren123', 10),
    bcrypt.hash('historical-locked-account', 10),
  ]);

  const owner = await prisma.user.upsert({
    where: { email: 'ownerdapoerdjawa@gmail.com' },
    update: {
      nama_user: 'Owner DapoerDjawa',
      role: 'owner',
      password_hash: ownerHash,
      email_verified_at: now,
      is_active: true,
    },
    create: {
      email: 'ownerdapoerdjawa@gmail.com',
      nama_user: 'Owner DapoerDjawa',
      role: 'owner',
      no_hp: '0895383270632',
      alamat: 'Perum BDS 2, Balikpapan Selatan',
      password_hash: ownerHash,
      email_verified_at: now,
      is_active: true,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admindapoerdjawa@gmail.com' },
    update: {
      nama_user: 'Admin DapoerDjawa',
      role: 'admin',
      password_hash: adminHash,
      email_verified_at: now,
      is_active: true,
    },
    create: {
      email: 'admindapoerdjawa@gmail.com',
      nama_user: 'Admin DapoerDjawa',
      role: 'admin',
      no_hp: '0895383270632',
      alamat: 'Perum BDS 2, Balikpapan Selatan',
      password_hash: adminHash,
      email_verified_at: now,
      is_active: true,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'rahmatrohmatdoni@gmail.com' },
    update: {
      nama_user: 'Rahmat Rohmat Doni',
      role: 'user',
      password_hash: userHash,
      email_verified_at: now,
      is_active: true,
    },
    create: {
      email: 'rahmatrohmatdoni@gmail.com',
      nama_user: 'Rahmat Rohmat Doni',
      role: 'user',
      no_hp: '0895383270632',
      alamat: 'Perum BDS 2 Blok A No. 12, Balikpapan Selatan',
      password_hash: userHash,
      email_verified_at: now,
      is_active: true,
    },
  });

  const historicalUser = await prisma.user.upsert({
    where: { email: 'historis.dapoerdjawa@gmail.com' },
    update: {
      nama_user: 'Pelanggan Historis',
      role: 'user',
      is_active: false,
    },
    create: {
      email: 'historis.dapoerdjawa@gmail.com',
      nama_user: 'Pelanggan Historis',
      role: 'user',
      password_hash: histHash,
      email_verified_at: now,
      is_active: false,
    },
  });

  console.log('[seed] Mengisi tabel shipping_areas (kecamatan Indonesia lokal)...');
  for (const area of SHIPPING_AREAS_SEED) {
    await prisma.shippingArea.upsert({
      where: { id: area.id },
      update: {
        name: area.name,
        city: area.city,
        province: area.province,
        postal_code: area.postal_code,
        zone: area.zone,
        label: area.label,
      },
      create: area,
    });
  }

  // Default address for customer so checkout can be tested immediately
  const existingAddr = await prisma.address.findFirst({
    where: { user_id: customer.id_user },
  });
  if (!existingAddr) {
    await prisma.address.create({
      data: {
        user_id: customer.id_user,
        label: 'Rumah',
        recipient_name: 'Rahmat Rohmat Doni',
        phone: '0895383270632',
        street: 'Perum BDS 2 Blok A No. 12, Sungainangka',
        postal_code: '76114',
        destination_id: 'IDNP15IDNC19IDND1519IDZ76114',
        destination_label: 'Balikpapan Selatan, Kota Balikpapan, Kalimantan Timur 76114',
        is_default: true,
      },
    });
  }

  console.log('[seed] Mengisi 12 produk dan 24 varian (stok awal = 50 semua)...');
  const variantLookup = new Map<string, { id: string; img: string }>();

  for (const item of PRODUCTS_SEED) {
    const product = await prisma.produk.upsert({
      where: { slug: item.slug },
      update: {
        nama_produk: item.nama_produk,
        deskripsi: item.deskripsi,
      },
      create: {
        nama_produk: item.nama_produk,
        slug: item.slug,
        deskripsi: item.deskripsi,
      },
    });

    const img = `/uploads/foto-produk/main-${item.slug}.png`;
    const foto2 = `/uploads/foto-produk/detail-${item.slug}.png`;
    const foto3 = `/uploads/foto-produk/macro-${item.slug}.png`;

    const specs = [
      { ukuran: '300gr', price: item.p300, berat: 340, tinggi: 6.5, diameter: 9 },
      { ukuran: '500gr', price: item.p500, berat: 550, tinggi: 8.5, diameter: 9 },
    ];

    for (const s of specs) {
      const existingVariant = await prisma.produkVarian.findFirst({
        where: { produk_id: product.id, ukuran: s.ukuran },
      });

      const saved = existingVariant
        ? await prisma.produkVarian.update({
            where: { id: existingVariant.id },
            data: {
              price: s.price,
              stok: 50,
              berat: s.berat,
              tinggi: s.tinggi,
              diameter: s.diameter,
              img,
              foto_2: foto2,
              foto_3: foto3,
            },
          })
        : await prisma.produkVarian.create({
            data: {
              produk_id: product.id,
              ukuran: s.ukuran,
              price: s.price,
              stok: 50,
              berat: s.berat,
              tinggi: s.tinggi,
              diameter: s.diameter,
              img,
              foto_2: foto2,
              foto_3: foto3,
            },
          });

      variantLookup.set(`${item.nama_produk}|${s.ukuran}`, { id: saved.id, img });
    }
  }

  console.log('[seed] Mengisi 5 hero_banners...');
  for (const b of BANNERS_SEED) {
    const existing = await prisma.heroBanner.findFirst({
      where: { title: b.title },
    });
    if (existing) {
      await prisma.heroBanner.update({
        where: { id: existing.id },
        data: {
          subtitle: b.subtitle,
          image_url: b.image_url,
          link_url: b.link_url,
          promo_code: b.promo_code,
          cta_text: b.cta_text,
          sort_order: b.sort_order,
          is_active: b.is_active,
        },
      });
    } else {
      await prisma.heroBanner.create({
        data: {
          title: b.title,
          subtitle: b.subtitle,
          image_url: b.image_url,
          link_url: b.link_url,
          promo_code: b.promo_code,
          cta_text: b.cta_text,
          sort_order: b.sort_order,
          is_active: b.is_active,
        },
      });
    }
  }

  console.log('[seed] Mengisi 4 promo_codes...');
  for (const p of PROMOS_SEED) {
    await prisma.promoCode.upsert({
      where: { code: p.code },
      update: {
        discount_type: p.discount_type,
        discount_value: p.discount_value,
        max_discount: p.max_discount,
        min_order_value: p.min_order_value,
        usage_limit: p.usage_limit,
        is_active: p.is_active,
        start_date: p.start_date,
        end_date: p.end_date,
      },
      create: p,
    });
  }

  // Import 876 historical orders from docs/data/data_penjualan_dapoerdjawa.csv
  const csvPath = path.resolve(backendRoot, '..', 'docs', 'data', 'data_penjualan_dapoerdjawa.csv');
  if (fs.existsSync(csvPath)) {
    console.log('[seed] Mengimpor data historis dari docs/data/data_penjualan_dapoerdjawa.csv...');
    const rows = parseCsvRows(fs.readFileSync(csvPath, 'utf8'));

    const grouped = new Map<string, Array<Record<string, string>>>();
    for (const r of rows) {
      const tid = r['id_transaksi'];
      if (!tid) continue;
      if (!grouped.has(tid)) grouped.set(tid, []);
      grouped.get(tid)!.push(r);
    }

    const statusMap: Record<string, string> = {
      Selesai: 'delivered',
      Dibatalkan: 'cancelled',
      Dikembalikan: 'returned',
    };

    const existingHist = await prisma.order.findMany({
      where: { invoice_number: { startsWith: 'HIST-' } },
      select: { invoice_number: true },
    });
    const existingSet = new Set(existingHist.map((o) => o.invoice_number));

    let insertedOrders = 0;
    for (const [tid, items] of grouped.entries()) {
      const invoiceNumber = `HIST-${tid}`;
      if (existingSet.has(invoiceNumber)) continue;

      const first = items[0];
      const mappedStatus = statusMap[first['status']] || 'delivered';
      const subtotal = items.reduce((acc, it) => acc + Number(it['subtotal'] || 0), 0);
      const createdAt = new Date(`${first['tanggal']}T12:00:00+08:00`);
      const source = first['sumber'] || 'Historis';

      await prisma.order.create({
        data: {
          invoice_number: invoiceNumber,
          user_id: historicalUser.id_user,
          status: mappedStatus,
          subtotal,
          discount: 0,
          shipping_cost: 0,
          grand_total: subtotal,
          shipping_courier: `Historis - ${source}`,
          payment_method: source.toLowerCase(),
          shipping_address: 'Balikpapan, Kalimantan Timur',
          shipping_city: 'Kota Balikpapan, Kalimantan Timur',
          shipping_postal_code: '76114',
          shipping_area_id: 'IDNP15IDNC19IDND1519IDZ76114',
          customer_name: first['nama_pembeli'] || 'Pelanggan',
          customer_phone: '08000000000',
          customer_note: `Impor historis ${source} (${tid})`,
          created_at: createdAt,
          order_items: {
            create: items.map((it) => {
              const key = `${it['nama_produk']}|${it['ukuran']}`;
              const variant = variantLookup.get(key);
              return {
                variant_id: variant?.id ?? null,
                product_name: it['nama_produk'],
                ukuran: it['ukuran'],
                product_image: variant?.img ?? null,
                price: Number(it['harga_satuan'] || 0),
                qty: Number(it['qty'] || 1),
                created_at: createdAt,
              };
            }),
          },
        },
      });
      insertedOrders++;
    }
    console.log(`[seed] Selesai impor order historis (${insertedOrders} baru, ${existingSet.size} sudah ada).`);
  } else {
    console.log('[seed] File CSV Data Penjualan tidak ditemukan, lewati impor historis.');
  }

  // Generate initial FP-Growth rules from delivered orders
  console.log('[seed] Menghitung aturan FP-Growth awal dari transaksi delivered...');
  const deliveredOrders = await prisma.order.findMany({
    where: { status: 'delivered' },
    select: {
      order_items: { select: { product_name: true } },
    },
  });
  const baskets = deliveredOrders
    .map((o) =>
      Array.from(new Set(o.order_items.map((i) => i.product_name.trim()).filter(Boolean))),
    )
    .filter((b) => b.length > 0);

  if (baskets.length > 0) {
    const fpResult = runFpGrowth(baskets, 0.03, 0.5);
    const rules = fpResult?.rules ?? [];
    await prisma.$transaction(async (tx) => {
      await tx.fpGrowthRule.deleteMany({});
      if (rules.length > 0) {
        await tx.fpGrowthRule.createMany({
          data: rules.map((r) => ({
            product_a: r.product_a,
            product_b: r.product_b,
            product_c: r.product_c,
            support: r.support,
            confidence: r.confidence,
            lift: r.lift,
            batch_id: 'seed-initial',
          })),
        });
      }
    });
    console.log(`[seed] Tersimpan ${rules.length} aturan FP-Growth dari ${baskets.length} basket delivered.`);
  }

  // Initial audit log entry
  const existingAudit = await prisma.auditLog.count();
  if (existingAudit === 0) {
    await prisma.auditLog.create({
      data: {
        user_id: owner.id_user,
        user_email: owner.email,
        user_role: owner.role,
        action: 'seed_local_database',
        entity_type: 'admin',
        details: { note: 'Inisialisasi database lokal SQLite + Prisma' },
      },
    });
  }

  console.log('[seed] Selesai! Semua data lokal siap.');
}

main()
  .catch((err) => {
    console.error('[seed] Gagal:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
