import { PrismaClient, type Role, type VendorStatus } from '@prisma/client';
import { hashPassword } from './lib/passwords';
import { slugify } from './lib/http';

// Idempotent: every write is an upsert (or guarded by an existence check), so it can run on every deploy.
const prisma = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL || process.env.DATABASE_URL });
const U = (id: string, w = 1200) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

const IMG = {
  olives: ['1591122523233-22037c1dec9f', '1775252498481-e90755fb91f9', '1698775942613-3e9fc114b2a1', '1758818710855-b60cf3b74de6', '1759480830490-8d04304c2c34', '1772358275035-50c01dca4538'],
  oil: ['1474979266404-7eaacbcd87c5', '1765118527220-da9c7a560b13', '1759749597834-4b8a8749934f', '1760445528824-7b6fa5f85f1a', '1652282556241-0ce13285d00f'],
  flavored: ['1765118527220-da9c7a560b13', '1596040033229-a9821ebd058d', '1474979266404-7eaacbcd87c5'],
  tapenade: ['1797394986722-e0739272c017', '1644753787071-8933b5daed2d', '1574202611423-a028032f0a13'],
  wood: ['1652282565092-874e3a9c67b1', '1624879904994-509be0b2adbd', '1557235841-38dd8b218087', '1688274165311-15de2165d686'],
  soap: ['1600857544200-b2f666a9a2ec', '1559561853-08451507cbe7'],
  gift: ['1607344645866-009c320b63e0', '1474979266404-7eaacbcd87c5', '1600857544200-b2f666a9a2ec'],
  pantry: ['1596040033229-a9821ebd058d', '1612257416648-ee7a6c533b4f', '1574202611423-a028032f0a13'],
  banner: ['1565459374854-6fa73a99abf5', '1544475925-9199e8ed85ab', '1629797278949-f75067a28371', '1758818710855-b60cf3b74de6', '1618100790047-3da47dcd5727'],
};

const CATEGORIES = [
  { slug: 'table-olives', name: 'Table Olives', img: IMG.olives[0] },
  { slug: 'extra-virgin-olive-oil', name: 'Extra Virgin Olive Oil', img: IMG.oil[0] },
  { slug: 'flavored-oils', name: 'Flavored Oils', img: IMG.flavored[0] },
  { slug: 'tapenades-spreads', name: 'Tapenades & Spreads', img: IMG.tapenade[0] },
  { slug: 'olive-wood', name: 'Olive Wood', img: IMG.wood[0] },
  { slug: 'olive-oil-soap-beauty', name: 'Olive Oil Soap & Beauty', img: IMG.soap[0] },
  { slug: 'gift-sets', name: 'Gift Sets', img: IMG.gift[0] },
  { slug: 'pantry', name: 'Pantry', img: IMG.pantry[0] },
] as const;
type Cat = (typeof CATEGORIES)[number]['slug'];
const CAT_IMG: Record<Cat, string[]> = {
  'table-olives': IMG.olives,
  'extra-virgin-olive-oil': IMG.oil,
  'flavored-oils': IMG.flavored,
  'tapenades-spreads': IMG.tapenade,
  'olive-wood': IMG.wood,
  'olive-oil-soap-beauty': IMG.soap,
  'gift-sets': IMG.gift,
  pantry: IMG.pantry,
};

const VENDORS = [
  { key: 'kalamata', email: 'vendor@olivia.test', password: 'Vendor123!', owner: 'Eleni Papadopoulos', name: 'Kalamata Groves', country: 'GR', status: 'APPROVED', desc: 'Three generations of family growers in the Messinia valley, curing Kalamata olives and pressing early-harvest oil.' },
  { key: 'sierra', email: 'sierra@olivia.test', password: 'Vendor123!', owner: 'Javier Morales', name: 'Sierra Verde Olivares', country: 'ES', status: 'APPROVED', desc: 'Picual and Hojiblanca estates in the hills of Jaén, Andalusia. Cold-extracted within four hours of harvest.' },
  { key: 'puglia', email: 'puglia@olivia.test', password: 'Vendor123!', owner: 'Giulia Rinaldi', name: 'Puglia Oro', country: 'IT', status: 'APPROVED', desc: 'Centuries-old Coratina trees on the Adriatic coast; bold, peppery oils and Bella di Cerignola olives.' },
  { key: 'atlas', email: 'atlas@olivia.test', password: 'Vendor123!', owner: 'Youssef Benali', name: 'Atlas Olive Co.', country: 'MA', status: 'APPROVED', desc: 'Cooperative of Berber farmers in the Atlas foothills producing Picholine Marocaine olives, preserved lemons and argan blends.' },
  { key: 'crete', email: 'crete@olivia.test', password: 'Vendor123!', owner: 'Nikos Stavrakis', name: 'Cretan Wood & Soap', country: 'GR', status: 'APPROVED', desc: 'Hand-turned olive wood from pruned Cretan trees, and cold-process olive oil soaps made in Chania.' },
  { key: 'newcomer', email: 'pending@olivia.test', password: 'Vendor123!', owner: 'Sam Carter', name: 'Napa Olive Mill', country: 'US', status: 'PENDING', desc: 'Californian mission olives — awaiting approval.' },
] as const;
type VKey = (typeof VENDORS)[number]['key'];

type V = [name: string, priceCents: number, stock: number, grams: number, compareAt?: number];
interface P { t: string; c: Cat; v: VKey; o: string; tags: string[]; d: string; vs: V[] }

const PRODUCTS: P[] = [
  // Table olives
  { t: 'Kalamata PDO Olives in Brine', c: 'table-olives', v: 'kalamata', o: 'Kalamata, Greece', tags: ['kalamata', 'pdo', 'brine'], d: 'Almond-shaped purple-black Kalamata olives, slit and cured for six months in sea-salt brine with red wine vinegar.', vs: [['350g jar', 899, 120, 600], ['1kg tin', 1999, 60, 1200, 2299]] },
  { t: 'Pitted Kalamata Olives with Oregano', c: 'table-olives', v: 'kalamata', o: 'Kalamata, Greece', tags: ['kalamata', 'pitted', 'herbs'], d: 'Hand-pitted Kalamatas marinated in extra virgin olive oil with wild mountain oregano.', vs: [['250g jar', 949, 80, 450]] },
  { t: 'Throuba Thassos Sun-Wrinkled Olives', c: 'table-olives', v: 'kalamata', o: 'Thassos, Greece', tags: ['throuba', 'dry-cured'], d: 'Tree-ripened black olives that wrinkle naturally on the branch, then are dry-salted. Rich, almost meaty.', vs: [['300g pouch', 1099, 45, 320]] },
  { t: 'Manzanilla Olives Stuffed with Anchovy', c: 'table-olives', v: 'sierra', o: 'Seville, Spain', tags: ['manzanilla', 'stuffed', 'anchovy'], d: 'Classic Sevillian tapa: firm green Manzanillas stuffed with Cantabrian anchovy paste.', vs: [['350g jar', 799, 150, 600], ['6 x 350g case', 4299, 20, 3600, 4794]] },
  { t: 'Gordal Queen Olives', c: 'table-olives', v: 'sierra', o: 'Andalusia, Spain', tags: ['gordal', 'large'], d: 'The "fat one" — giant, meaty Gordal olives with a mild, buttery flavour. Perfect for martinis.', vs: [['400g jar', 1149, 70, 650]] },
  { t: 'Bella di Cerignola Green Olives', c: 'table-olives', v: 'puglia', o: 'Cerignola, Italy', tags: ['cerignola', 'green', 'dop'], d: 'Enormous bright-green olives from Puglia, crunchy and gently sweet.', vs: [['300g jar', 1049, 90, 550], ['1kg tin', 2899, 25, 1200]] },
  { t: 'Taggiasca Olives in Extra Virgin Oil', c: 'table-olives', v: 'puglia', o: 'Liguria, Italy', tags: ['taggiasca', 'ligurian'], d: 'Small, delicate Ligurian olives with fruity, wine-like notes, packed in their own oil.', vs: [['180g jar', 1299, 55, 350]] },
  { t: 'Picholine Marocaine Cracked Olives', c: 'table-olives', v: 'atlas', o: 'Meknes, Morocco', tags: ['picholine', 'cracked', 'lemon'], d: 'Cracked green olives cured with preserved lemon, garlic and harissa.', vs: [['350g jar', 849, 100, 600]] },
  { t: 'Beldi Black Dry-Cured Olives', c: 'table-olives', v: 'atlas', o: 'Marrakech, Morocco', tags: ['beldi', 'dry-cured', 'black'], d: 'Salt-cured black olives with an intense, slightly bitter flavour. A Moroccan breakfast staple.', vs: [['300g pouch', 799, 75, 320]] },

  // EVOO
  { t: 'Early Harvest Koroneiki EVOO', c: 'extra-virgin-olive-oil', v: 'kalamata', o: 'Messinia, Greece', tags: ['koroneiki', 'early-harvest', 'high-polyphenol'], d: 'Pressed from green October olives. Grassy, bitter and peppery with over 600 mg/kg polyphenols.', vs: [['500ml bottle', 2499, 140, 900], ['3L tin', 8999, 30, 3200, 9999]] },
  { t: 'Kalamata Estate Extra Virgin Olive Oil', c: 'extra-virgin-olive-oil', v: 'kalamata', o: 'Kalamata, Greece', tags: ['estate', 'everyday'], d: 'Our everyday oil: balanced, fruity and smooth. Acidity below 0.3%.', vs: [['750ml bottle', 1899, 200, 1300], ['5L tin', 7499, 40, 5200]] },
  { t: 'Picual Single-Estate EVOO', c: 'extra-virgin-olive-oil', v: 'sierra', o: 'Jaén, Spain', tags: ['picual', 'single-estate'], d: 'Robust Picual with notes of tomato leaf and green almond. Gold medal, NYIOOC.', vs: [['500ml bottle', 2199, 110, 900], ['2L tin', 6499, 35, 2200]] },
  { t: 'Hojiblanca Cold-Extracted EVOO', c: 'extra-virgin-olive-oil', v: 'sierra', o: 'Córdoba, Spain', tags: ['hojiblanca', 'cold-extracted'], d: 'Softer and sweeter than Picual, with ripe apple and artichoke finish.', vs: [['500ml bottle', 1999, 95, 900]] },
  { t: 'Arbequina Mild EVOO', c: 'extra-virgin-olive-oil', v: 'sierra', o: 'Catalonia, Spain', tags: ['arbequina', 'mild'], d: 'Buttery and delicate — great for baking and dressings.', vs: [['750ml bottle', 1799, 130, 1300]] },
  { t: 'Coratina Robust EVOO', c: 'extra-virgin-olive-oil', v: 'puglia', o: 'Bari, Italy', tags: ['coratina', 'robust', 'high-polyphenol'], d: 'Intensely peppery Coratina from Puglia, famous for its throat-catching finish.', vs: [['500ml bottle', 2399, 85, 900], ['3L bag-in-box', 7999, 20, 3200]] },
  { t: 'Puglia Oro Unfiltered Novello', c: 'extra-virgin-olive-oil', v: 'puglia', o: 'Andria, Italy', tags: ['novello', 'unfiltered', 'limited'], d: 'The first oil of the season, bottled unfiltered within days of pressing. Limited release.', vs: [['500ml bottle', 2799, 40, 900]] },
  { t: 'Atlas Mountain Organic EVOO', c: 'extra-virgin-olive-oil', v: 'atlas', o: 'Atlas Mountains, Morocco', tags: ['organic', 'picholine'], d: 'Certified organic oil from high-altitude groves, with herbaceous and green banana notes.', vs: [['500ml bottle', 1699, 120, 900], ['1L bottle', 2999, 60, 1700]] },

  // Flavored
  { t: 'Lemon Agrumato Olive Oil', c: 'flavored-oils', v: 'puglia', o: 'Puglia, Italy', tags: ['lemon', 'agrumato'], d: 'Olives and whole lemons crushed together — bright, zesty, wonderful on fish.', vs: [['250ml bottle', 1499, 90, 500]] },
  { t: 'Chili Infused Olive Oil', c: 'flavored-oils', v: 'puglia', o: 'Calabria, Italy', tags: ['chili', 'spicy'], d: 'Calabrian peperoncino infused in extra virgin oil. Drizzle on pizza.', vs: [['250ml bottle', 1399, 110, 500]] },
  { t: 'Garlic & Rosemary Olive Oil', c: 'flavored-oils', v: 'sierra', o: 'Andalusia, Spain', tags: ['garlic', 'rosemary'], d: 'Roasted garlic and fresh rosemary steeped in Arbequina oil.', vs: [['250ml bottle', 1299, 100, 500]] },
  { t: 'Blood Orange Olive Oil', c: 'flavored-oils', v: 'sierra', o: 'Valencia, Spain', tags: ['orange', 'citrus'], d: 'Co-milled with Valencian blood oranges. Try it on dark chocolate cake.', vs: [['250ml bottle', 1499, 60, 500]] },
  { t: 'White Truffle Olive Oil', c: 'flavored-oils', v: 'puglia', o: 'Umbria, Italy', tags: ['truffle', 'gourmet'], d: 'Extra virgin oil with Umbrian white truffle aroma. A few drops on risotto or fries.', vs: [['100ml bottle', 1899, 50, 250]] },
  { t: 'Basil Olive Oil', c: 'flavored-oils', v: 'kalamata', o: 'Messinia, Greece', tags: ['basil', 'herb'], d: 'Fresh Genovese basil cold-infused in Koroneiki oil.', vs: [['250ml bottle', 1299, 70, 500]] },

  // Tapenades
  { t: 'Kalamata Olive Tapenade', c: 'tapenades-spreads', v: 'kalamata', o: 'Kalamata, Greece', tags: ['tapenade', 'kalamata'], d: 'Kalamata olives, capers and lemon, stone-ground with extra virgin oil.', vs: [['180g jar', 899, 130, 320]] },
  { t: 'Green Olive & Almond Tapenade', c: 'tapenades-spreads', v: 'sierra', o: 'Seville, Spain', tags: ['tapenade', 'almond'], d: 'Manzanilla olives with Marcona almonds and parsley.', vs: [['180g jar', 849, 90, 320]] },
  { t: 'Sun-Dried Tomato & Olive Spread', c: 'tapenades-spreads', v: 'puglia', o: 'Puglia, Italy', tags: ['tomato', 'spread'], d: 'Sweet sun-dried tomatoes blended with black olives and oregano.', vs: [['190g jar', 899, 85, 330]] },
  { t: 'Harissa Olive Paste', c: 'tapenades-spreads', v: 'atlas', o: 'Fez, Morocco', tags: ['harissa', 'spicy'], d: 'Black olives and rose harissa — smoky, spicy, addictive.', vs: [['180g jar', 899, 75, 320]] },
  { t: 'Artichoke & Olive Pâté', c: 'tapenades-spreads', v: 'puglia', o: 'Puglia, Italy', tags: ['artichoke', 'pate'], d: 'Silky artichoke hearts with green olives and pecorino.', vs: [['180g jar', 949, 60, 320]] },

  // Olive wood
  { t: 'Olive Wood Serving Board', c: 'olive-wood', v: 'crete', o: 'Chania, Crete', tags: ['board', 'handmade'], d: 'Live-edge board cut from a single piece of pruned olive wood. Every grain pattern is unique.', vs: [['Medium 35cm', 4499, 25, 1200], ['Large 45cm', 5999, 15, 1800]] },
  { t: 'Olive Wood Salad Servers', c: 'olive-wood', v: 'crete', o: 'Chania, Crete', tags: ['utensils', 'handmade'], d: 'A pair of hand-carved salad servers, finished with food-safe olive oil.', vs: [['Pair 30cm', 2899, 40, 250]] },
  { t: 'Olive Wood Mortar & Pestle', c: 'olive-wood', v: 'crete', o: 'Crete, Greece', tags: ['mortar', 'kitchen'], d: 'Dense olive wood mortar for herbs, garlic and spices.', vs: [['12cm', 3499, 30, 900]] },
  { t: 'Olive Wood Spoon Set', c: 'olive-wood', v: 'crete', o: 'Crete, Greece', tags: ['spoons', 'set'], d: 'Set of three cooking spoons in graduated sizes.', vs: [['Set of 3', 3299, 50, 300]] },
  { t: 'Olive Wood Olive Bowl with Pit Dish', c: 'olive-wood', v: 'kalamata', o: 'Messinia, Greece', tags: ['bowl', 'serving'], d: 'Double bowl — one side for olives, one for pits.', vs: [['20cm', 3799, 20, 600]] },

  // Soap & beauty
  { t: 'Pure Olive Oil Castile Soap', c: 'olive-oil-soap-beauty', v: 'crete', o: 'Chania, Crete', tags: ['soap', 'castile', 'vegan'], d: 'Cold-process soap made with 100% extra virgin olive oil. Gentle enough for babies.', vs: [['Single bar 120g', 699, 200, 130], ['Pack of 4', 2399, 60, 520, 2796]] },
  { t: 'Olive & Lavender Soap', c: 'olive-oil-soap-beauty', v: 'crete', o: 'Crete, Greece', tags: ['soap', 'lavender'], d: 'Olive oil soap scented with Cretan lavender essential oil.', vs: [['Single bar 120g', 749, 150, 130]] },
  { t: 'Aleppo-Style Olive & Laurel Soap', c: 'olive-oil-soap-beauty', v: 'atlas', o: 'Morocco', tags: ['soap', 'laurel'], d: 'Traditional olive and laurel-berry oil soap, aged nine months.', vs: [['Bar 200g', 999, 90, 210]] },
  { t: 'Olive Leaf Hand Cream', c: 'olive-oil-soap-beauty', v: 'crete', o: 'Crete, Greece', tags: ['hand-cream', 'olive-leaf'], d: 'Rich hand cream with olive oil, olive leaf extract and shea butter.', vs: [['75ml tube', 1499, 80, 100]] },
  { t: 'Olive Oil Lip Balm Trio', c: 'olive-oil-soap-beauty', v: 'kalamata', o: 'Greece', tags: ['lip-balm', 'gift'], d: 'Beeswax and olive oil balms: honey, mint and unscented.', vs: [['3 x 10g', 1199, 120, 60]] },

  // Gift sets
  { t: 'Greek Olive Lover Gift Box', c: 'gift-sets', v: 'kalamata', o: 'Greece', tags: ['gift', 'sampler'], d: 'Early-harvest EVOO, Kalamata olives, tapenade and an olive wood spoon in a keepsake box.', vs: [['Standard', 6999, 35, 2200, 7999]] },
  { t: 'Spanish Tapas Gift Set', c: 'gift-sets', v: 'sierra', o: 'Spain', tags: ['gift', 'tapas'], d: 'Picual EVOO, stuffed Manzanillas, Gordal olives and almond tapenade.', vs: [['Standard', 5999, 30, 2100]] },
  { t: 'Italian Oil Tasting Trio', c: 'gift-sets', v: 'puglia', o: 'Italy', tags: ['gift', 'tasting'], d: 'Three 100ml oils — Coratina, lemon agrumato and chili — with tasting notes.', vs: [['3 x 100ml', 3999, 45, 900]] },
  { t: 'Spa Day Olive Soap Gift Set', c: 'gift-sets', v: 'crete', o: 'Crete, Greece', tags: ['gift', 'soap'], d: 'Four soaps, hand cream and an olive wood soap dish.', vs: [['Standard', 4999, 25, 900]] },

  // Pantry
  { t: 'Preserved Moroccan Lemons', c: 'pantry', v: 'atlas', o: 'Morocco', tags: ['lemon', 'preserved'], d: 'Beldi lemons salt-preserved for tagines and salads.', vs: [['400g jar', 899, 70, 650]] },
  { t: 'Ras el Hanout Spice Blend', c: 'pantry', v: 'atlas', o: 'Marrakech, Morocco', tags: ['spice', 'blend'], d: 'Hand-blended from 21 spices including rose petals and cardamom.', vs: [['80g tin', 999, 100, 120]] },
  { t: 'Aged Balsamic Vinegar of Modena', c: 'pantry', v: 'puglia', o: 'Modena, Italy', tags: ['balsamic', 'vinegar'], d: 'IGP balsamic aged 8 years in oak barrels. The perfect partner for olive oil.', vs: [['250ml bottle', 1999, 65, 500]] },
  { t: 'Greek Wild Thyme Honey', c: 'pantry', v: 'kalamata', o: 'Crete, Greece', tags: ['honey', 'thyme'], d: 'Raw honey from bees foraging wild thyme in the olive groves.', vs: [['450g jar', 1699, 80, 600]] },
  { t: 'Sherry Vinegar Reserva', c: 'pantry', v: 'sierra', o: 'Jerez, Spain', tags: ['vinegar', 'sherry'], d: 'Solera-aged sherry vinegar for vinaigrettes and gazpacho.', vs: [['375ml bottle', 1399, 55, 650]] },
  { t: 'Olive Oil Crackers with Sea Salt', c: 'pantry', v: 'sierra', o: 'Seville, Spain', tags: ['crackers', 'snack'], d: 'Thin, crisp tortas made with extra virgin olive oil and flaky sea salt.', vs: [['Pack of 6', 699, 140, 200]] },
];

async function upsertUser(email: string, password: string, name: string, role: Role) {
  const passwordHash = await hashPassword(password);
  return prisma.user.upsert({
    where: { email },
    update: { role, name },
    create: { email, passwordHash, name, role, emailVerified: true },
  });
}

export async function runSeed() {
  console.log('Seeding Olivia Market...');
  await upsertUser('admin@olivia.test', 'Admin123!', 'Olivia Admin', 'ADMIN');
  const customer = await upsertUser('customer@olivia.test', 'Customer123!', 'Chris Customer', 'CUSTOMER');
  const customer2 = await upsertUser('maria@olivia.test', 'Customer123!', 'Maria Rossi', 'CUSTOMER');

  const cats: Record<string, string> = {};
  for (const [i, c] of CATEGORIES.entries()) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      update: { name: c.name, sortOrder: i, imageUrl: U(c.img, 800) },
      create: { slug: c.slug, name: c.name, sortOrder: i, imageUrl: U(c.img, 800) },
    });
    cats[c.slug] = row.id;
  }

  const vendors: Record<string, string> = {};
  for (const [i, v] of VENDORS.entries()) {
    const owner = await upsertUser(v.email, v.password, v.owner, 'VENDOR');
    const row = await prisma.vendor.upsert({
      where: { ownerId: owner.id },
      update: { status: v.status as VendorStatus },
      create: {
        ownerId: owner.id,
        name: v.name,
        slug: slugify(v.name),
        description: v.desc,
        status: v.status as VendorStatus,
        country: v.country,
        supportEmail: v.email,
        logoUrl: U(IMG.olives[i % IMG.olives.length], 300),
        bannerUrl: U(IMG.banner[i % IMG.banner.length], 1600),
        stripeAccountId: v.status === 'APPROVED' ? `acct_mock_seed_${v.key}` : null,
        payoutsEnabled: v.status === 'APPROVED',
        commissionPct: v.key === 'crete' ? 8 : null,
      },
    });
    vendors[v.key] = row.id;
  }

  let n = 0;
  for (const p of PRODUCTS) {
    const slug = slugify(p.t);
    const pool = CAT_IMG[p.c];
    const images = [0, 1].map((k) => ({ url: U(pool[(n + k) % pool.length]), alt: p.t, sortOrder: k }));
    const product = await prisma.product.upsert({
      where: { slug },
      update: { title: p.t, description: p.d, origin: p.o, tags: p.tags, status: 'ACTIVE', categoryId: cats[p.c] },
      create: {
        slug,
        title: p.t,
        description: p.d,
        origin: p.o,
        tags: p.tags,
        status: 'ACTIVE',
        vendorId: vendors[p.v],
        categoryId: cats[p.c],
        createdAt: new Date(Date.now() - (PRODUCTS.length - n) * 86400_000),
      },
    });
    await prisma.productImage.deleteMany({ where: { productId: product.id } });
    await prisma.productImage.createMany({ data: images.map((im) => ({ ...im, productId: product.id })) });
    for (const [k, [name, priceCents, stock, weightGrams, compareAtCents]] of p.vs.entries()) {
      const sku = `${slug.slice(0, 20).toUpperCase()}-${k + 1}`;
      await prisma.productVariant.upsert({
        where: { sku },
        update: { name, priceCents, compareAtCents: compareAtCents ?? null, weightGrams },
        create: { sku, name, priceCents, compareAtCents: compareAtCents ?? null, stock, weightGrams, productId: product.id },
      });
    }
    n++;
  }

  // Coupons
  await prisma.coupon.upsert({
    where: { code: 'WELCOME10' },
    update: {},
    create: { code: 'WELCOME10', type: 'PERCENT', value: 10, minSubtotalCents: 2000, isActive: true },
  });
  await prisma.coupon.upsert({
    where: { code: 'KALAMATA5' },
    update: {},
    create: { code: 'KALAMATA5', vendorId: vendors.kalamata, type: 'FIXED', value: 500, minSubtotalCents: 3000, isActive: true },
  });

  // Addresses
  if ((await prisma.address.count({ where: { userId: customer.id } })) === 0) {
    await prisma.address.create({
      data: { userId: customer.id, label: 'Home', name: 'Chris Customer', line1: '123 Market Street', city: 'San Francisco', state: 'CA', postalCode: '94103', country: 'US', phone: '+1 415 555 0100', isDefault: true },
    });
  }

  // A delivered historical order + reviews so ratings/analytics have data.
  if ((await prisma.order.count({ where: { userId: customer.id } })) === 0) {
    const variants = await prisma.productVariant.findMany({
      where: { product: { vendorId: { in: [vendors.kalamata, vendors.sierra] } } },
      include: { product: { select: { id: true, title: true, vendorId: true } } },
      take: 4,
      orderBy: { sku: 'asc' },
    });
    const byVendor = new Map<string, typeof variants>();
    for (const v of variants) byVendor.set(v.product.vendorId, [...(byVendor.get(v.product.vendorId) ?? []), v]);
    const subtotal = variants.reduce((s, v) => s + v.priceCents, 0);
    const created = new Date(Date.now() - 10 * 86400_000);
    const order = await prisma.order.create({
      data: {
        number: 'OM-SEED-000001',
        userId: customer.id,
        status: 'DELIVERED',
        subtotalCents: subtotal,
        shippingCents: 599 * byVendor.size,
        discountCents: 0,
        taxCents: 0,
        totalCents: subtotal + 599 * byVendor.size,
        shippingAddress: { name: 'Chris Customer', line1: '123 Market Street', city: 'San Francisco', state: 'CA', postalCode: '94103', country: 'US' },
        paidAt: created,
        createdAt: created,
      },
    });
    for (const [vendorId, vs] of byVendor) {
      const sub = vs.reduce((s, v) => s + v.priceCents, 0);
      const commission = Math.round(sub * 0.1);
      await prisma.vendorOrder.create({
        data: {
          orderId: order.id,
          vendorId,
          status: 'DELIVERED',
          subtotalCents: sub,
          shippingCents: 599,
          commissionCents: commission,
          payoutCents: sub + 599 - commission,
          carrier: 'UPS',
          trackingNumber: '1Z999AA10123456784',
          shippedAt: created,
          deliveredAt: created,
          createdAt: created,
          items: {
            create: vs.map((v) => ({ orderId: order.id, variantId: v.id, productId: v.product.id, productTitle: v.product.title, variantName: v.name, priceCents: v.priceCents, quantity: 1 })),
          },
        },
      });
    }
    const items = await prisma.orderItem.findMany({ where: { orderId: order.id } });
    const reviewTexts = [
      [5, 'Outstanding', 'Best olives I have had outside of Greece. Will reorder.'],
      [4, 'Very good', 'Lovely flavour, arrived well packed.'],
      [5, 'Peppery and fresh', 'You can really taste the early harvest.'],
      [4, 'Great value', 'Excellent quality for the price.'],
    ] as const;
    for (const [i, it] of items.entries()) {
      const [rating, title, body] = reviewTexts[i % reviewTexts.length];
      await prisma.review.create({ data: { productId: it.productId!, userId: customer.id, orderItemId: it.id, rating, title, body } });
      await prisma.review.create({ data: { productId: it.productId!, userId: customer2.id, rating: rating === 5 ? 4 : 5, title: 'Lovely', body: 'Gifted to family, everyone loved it.' } });
    }
  }

  // Recompute denormalized ratings
  const products = await prisma.product.findMany({ select: { id: true } });
  for (const p of products) {
    const agg = await prisma.review.aggregate({ where: { productId: p.id, status: 'VISIBLE' }, _avg: { rating: true }, _count: { _all: true } });
    await prisma.product.update({ where: { id: p.id }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count._all } });
  }
  for (const vid of Object.values(vendors)) {
    const agg = await prisma.review.aggregate({ where: { status: 'VISIBLE', product: { vendorId: vid } }, _avg: { rating: true }, _count: { _all: true } });
    await prisma.vendor.update({ where: { id: vid }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count._all } });
  }

  console.log(`Seeded: ${CATEGORIES.length} categories, ${VENDORS.length} vendors, ${PRODUCTS.length} products.`);
}

if (require.main === module) {
  runSeed()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

export async function disconnectSeed() {
  await prisma.$disconnect();
}
