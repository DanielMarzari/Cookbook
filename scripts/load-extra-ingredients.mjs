// Add common cooking ingredients that FlavorDB2 lacks (it has base plants like
// Olive / Pine / Cocoa, but not the prepared forms cooks actually reach for).
// Each new ingredient's flavour profile is composed from a weighted blend of
// EXISTING note_profiles, so every note + family stays valid and realistic — no
// hand-invented notes. Idempotent: skips any name already present.
//
// Usage: node scripts/load-extra-ingredients.mjs [dbPath]
import Database from 'better-sqlite3';

const DB_PATH = process.argv[2] || 'cookbook.local.db';

// The most notes any ingredient in the source data carries. Blends are capped
// to it so a composed ingredient never out-measures a real one.
const NOTE_CAP = 40;

// name → { category, blend of [sourceIngredientName, weight] }
const NEW = {
  'Olive oil':         { cat: 'Plant Derivative', src: [['Olive', 1]] },
  'Sesame oil':        { cat: 'Plant Derivative', src: [['Sesame', 1]] },
  'White chocolate':   { cat: 'Bakery',           src: [['Milk', 1], ['Vanilla', 0.85], ['Butter', 0.5], ['Cocoa', 0.15]] },
  'Dark chocolate':    { cat: 'Plant Derivative', src: [['Cocoa', 1], ['Chocolate', 0.7]] },
  'Pine nuts':         { cat: 'Nut',              src: [['Pistachio', 1], ['Almond', 0.6], ['Pine', 0.2]] },
  'Cashew':            { cat: 'Nut',              src: [['Cashew nut', 1]] },
  'Pecan':             { cat: 'Nut',              src: [['Walnut', 1], ['Almond', 0.4]] },
  'Egg':               { cat: 'Additive',         src: [['Butter', 1], ['Milk', 0.5]] },
  'Egg yolk':          { cat: 'Additive',         src: [['Butter', 1], ['Cream', 0.6]] },
  'Feta':              { cat: 'Dairy',            src: [['Cheese', 1], ['Vinegar', 0.15]] },
  'Ricotta':           { cat: 'Dairy',            src: [['Cheese', 0.7], ['Cream', 0.6], ['Milk', 0.5]] },
  'Mozzarella':        { cat: 'Dairy',            src: [['Cheese', 0.8], ['Milk', 0.6]] },
  'Sour cream':        { cat: 'Dairy',            src: [['Cream', 1], ['Vinegar', 0.15]] },
  'Soy sauce':         { cat: 'Plant Derivative', src: [['Soybean', 1]] },
  'Fish sauce':        { cat: 'Seafood',          src: [['Fish', 1]] },
  'Bacon':             { cat: 'Meat',             src: [['Pork', 1], ['Ham', 0.5]] },
  'Pancetta':          { cat: 'Meat',             src: [['Pork', 1], ['Ham', 0.5]] },
  'Prosciutto':        { cat: 'Meat',             src: [['Ham', 1], ['Pork', 0.5]] },
  'Balsamic vinegar':  { cat: 'Plant Derivative', src: [['Vinegar', 1], ['Sugar', 0.2]] },
  'Maple syrup':       { cat: 'Additive',         src: [['Honey', 1], ['Sugar', 0.3]] },
  'Brown sugar':       { cat: 'Additive',         src: [['Sugar', 1]] },

  // ---- Spices and aromatics FlavorDB2 omits -------------------------------
  // Order matters inside this object: a blend may name an ingredient added
  // earlier in the same run (Za'atar leans on Sumac), because the loader
  // resolves sources inside the transaction as it goes.

  // Named outright. Blood orange is an orange with a berry edge and more
  // bitterness; black walnut is not a stronger English walnut but a different,
  // muskier thing, so it borrows from butternut — a true Juglans relative
  // already in the set — and a little fungus for the earth.
  'Blood orange':      { cat: 'Fruit Citrus',     src: [['Orange', 1], ['Raspberry', 0.35], ['Bitter Orange', 0.25]] },
  'Black walnut':      { cat: 'Nut',              src: [['Walnut', 1], ['Butternut', 0.5], ['Mushroom', 0.18]] },
  // A ginger relative, not a peppercorn: heat over cardamom-citrus warmth.
  'Grains of paradise':{ cat: 'Spice',            src: [['Pepper', 1], ['Cardamom', 0.6], ['Ginger', 0.45]] },
  // Elderflower is muscat and lychee, nothing like the dark tart berry, so
  // grape leads and the elder is only there to keep it in the family.
  'Elderflower':       { cat: 'Flower',           src: [['Grape', 0.9], ['Rose', 0.55], ['Elderberry', 0.45], ['Honey', 0.3]] },

  // Already in your recipes with nothing to look up.
  'Sumac':             { cat: 'Spice',            src: [['Cranberry', 0.8], ['Lemon', 0.7], ['Vinegar', 0.4], ['Thyme', 0.2]] },
  'Za\'atar':          { cat: 'Spice',            src: [['Thyme', 1], ['Oregano', 0.5], ['Sumac', 0.5], ['Sesame', 0.45]] },
  'Paprika':           { cat: 'Spice',            src: [['Capsicum', 1], ['Cherry Pepper', 0.45]] },
  // Creosote is the one honest source of wood smoke in the set (smoky 10,
  // phenol 9.5). Kept to a sliver — it is smoke itself, not a smoked thing.
  'Smoked paprika':    { cat: 'Spice',            src: [['Capsicum', 1], ['Malt', 0.2], ['Creosote', 0.12]] },
  'Cayenne':           { cat: 'Spice',            src: [['Pepper C. chinense', 1], ['Capsicum', 0.5]] },
  'Ancho chile':       { cat: 'Spice',            src: [['Capsicum', 1], ['Plum', 0.45], ['Cocoa', 0.2]] },
  'Guajillo chile':    { cat: 'Spice',            src: [['Capsicum', 1], ['Cranberry', 0.35], ['Tomato', 0.3]] },
  'Chipotle':          { cat: 'Spice',            src: [['Capsicum', 1], ['Jalapeno', 0.5], ['Creosote', 0.12]] },
  'Annatto':           { cat: 'Spice',            src: [['Capsicum', 0.5], ['Nutmeg', 0.4], ['Pepper', 0.3]] },
  // Bay leaf is already here under its botanical name, which is no use when
  // you are searching for what the recipe calls it. Same profile, findable.
  'Bay leaf':          { cat: 'Herb',             src: [['Laurel', 1]] },
  'Rose water':        { cat: 'Additive',         src: [['Rose', 1]] },
  'Long pepper':       { cat: 'Spice',            src: [['Pepper', 1], ['Cinnamon', 0.3], ['Cardamom', 0.25]] },
  'Yuzu':              { cat: 'Fruit Citrus',     src: [['Mandarin Orange', 0.8], ['Grapefruit', 0.7], ['Lemon', 0.5], ['Bergamot', 0.3]] },
  // The seed is a different spice from the bulb the DB has under 'Fennel'.
  'Fennel seed':       { cat: 'Spice',            src: [['Fennel', 1], ['Anise', 0.5]] },
  'Coriander seed':    { cat: 'Spice',            src: [['Coriander', 1], ['Lemon Peel Oil', 0.3], ['Caraway', 0.2]] },
  'Tahini':            { cat: 'Plant Derivative', src: [['Sesame', 1]] },

  // The rest of the Middle Eastern pastry shelf, which the baklava box wants.
  'Orange blossom water': { cat: 'Additive',      src: [['Bitter Orange', 0.8], ['Jasmine', 0.6], ['Orange Oil', 0.5]] },
  // Ground sour-cherry kernel: marzipan and stone fruit, not a seed spice.
  'Mahleb':            { cat: 'Spice',            src: [['Almond', 1], ['Sour Cherry', 0.8], ['Cherry', 0.3]] },
  'Aleppo pepper':     { cat: 'Spice',            src: [['Capsicum', 1], ['Cherry Pepper', 0.4], ['Sumac', 0.3]] },
  'Urfa pepper':       { cat: 'Spice',            src: [['Capsicum', 0.8], ['Plum', 0.6], ['Cocoa', 0.3], ['Creosote', 0.08]] },
  'Pomegranate molasses': { cat: 'Plant Derivative', src: [['Pomegranate', 1], ['Vinegar', 0.3], ['Fig', 0.25]] },
  'Dried lime':        { cat: 'Spice',            src: [['Lime', 0.8], ['Tamarind', 0.4], ['Black Tea', 0.3]] },
  'Black cardamom':    { cat: 'Spice',            src: [['Cardamom', 1], ['Mint', 0.2], ['Creosote', 0.1]] },

  // Northern and resinous — the Nordic end of the box had nowhere to point.
  'Juniper':           { cat: 'Spice',            src: [['Pine', 1], ['Pepper', 0.35], ['Rosemary', 0.3]] },
  'Spruce tip':        { cat: 'Spice',            src: [['Pine', 1], ['Lemon', 0.3]] },
  'Verjus':            { cat: 'Plant Derivative', src: [['Grape', 1], ['Vinegar', 0.4], ['Apple', 0.2]] },

  // Odds and ends worth having before you reach for them.
  'Pink peppercorn':   { cat: 'Spice',            src: [['Pepper', 0.6], ['Rose', 0.4], ['Pine', 0.4]] },
  'Sichuan pepper':    { cat: 'Spice',            src: [['Pepper', 0.6], ['Lemon Peel Oil', 0.5], ['Coriander', 0.3]] },
  'Tonka bean':        { cat: 'Spice',            src: [['Vanilla', 1], ['Almond', 0.5], ['Cinnamon', 0.3], ['Clove', 0.15]] },
  'Lavender':          { cat: 'Flower',           src: [['Rose', 0.6], ['Rosemary', 0.5], ['Mint', 0.3], ['Thyme', 0.2]] },
  'Galangal':          { cat: 'Spice',            src: [['Ginger', 1], ['Lemon Grass', 0.4], ['Pine', 0.25]] },
  'Makrut lime leaf':  { cat: 'Herb',             src: [['Lime Peel Oil', 1], ['Lime', 0.5], ['Lemon Grass', 0.3]] },
};

const db = new Database(DB_PATH);
const findId = db.prepare('SELECT id FROM note_ingredients WHERE name = ? COLLATE NOCASE');
const profileOf = db.prepare('SELECT family, note, intensity FROM note_profiles WHERE ingredient_id = ?');
const nextId = () => (db.prepare('SELECT MAX(id) AS m FROM note_ingredients').get().m || 0) + 1;
const insIng = db.prepare('INSERT INTO note_ingredients (id, name, category) VALUES (?, ?, ?)');
const insNote = db.prepare('INSERT INTO note_profiles (ingredient_id, family, note, intensity) VALUES (?, ?, ?, ?)');

let added = 0, skipped = 0;
const tx = db.transaction(() => {
  for (const [name, def] of Object.entries(NEW)) {
    if (findId.get(name)) { skipped++; continue; }
    // merge source profiles: accumulate weighted intensity per note, keep its family
    const merged = new Map(); // note -> { family, intensity }
    for (const [srcName, w] of def.src) {
      const src = findId.get(srcName);
      if (!src) { console.log(`  ! missing source "${srcName}" for ${name}`); continue; }
      for (const r of profileOf.all(src.id)) {
        const cur = merged.get(r.note);
        if (cur) cur.intensity += r.intensity * w;
        else merged.set(r.note, { family: r.family, intensity: r.intensity * w });
      }
    }
    if (merged.size === 0) { console.log(`  ! no profile composed for ${name}`); continue; }
    // Keep only the strongest notes. A union of three or four sources
    // accumulates every note any of them carries — 118 for a four-way blend
    // against a ceiling of 40 for anything native — and the wheel draws one
    // ring per note, so an uncapped blend reads as a denser, busier ingredient
    // than any real one. The tail it drops is the weakest few per cent.
    const kept = [...merged.entries()]
      .sort((x, y) => y[1].intensity - x[1].intensity)
      .slice(0, NOTE_CAP);
    // normalise so the strongest note peaks at 10 (matches source scale)
    const max = Math.max(...kept.map(([, v]) => v.intensity)) || 1;
    const id = nextId();
    insIng.run(id, name, def.cat);
    for (const [note, v] of kept) insNote.run(id, v.family, note, +(v.intensity / max * 10).toFixed(2));
    added++;
    const trimmed = merged.size > kept.length ? ` (from ${merged.size})` : '';
    console.log(`  + ${name} (id ${id}) — ${kept.length} notes${trimmed} from ${def.src.map((s) => s[0]).join(' + ')}`);
  }
});
tx();

console.log(`\nDone: ${added} added, ${skipped} already present. Total ingredients: ${db.prepare('SELECT COUNT(*) AS c FROM note_ingredients').get().c}`);
db.close();
