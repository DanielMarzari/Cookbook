import Link from "next/link";
import PhotoDesk, { type PhotoRow } from "@/components/charcuterie/PhotoDesk";
import { ITEM_PHOTOS, VERIFIED_PHOTOS } from "@/lib/charcuterie/photos";
import { THEMES } from "@/lib/charcuterie/themes";
import { ITEMS } from "@/lib/charcuterie/items";
import { photoKey, photographableCuts } from "@/lib/charcuterie/photo-keys";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ingredient photos · Charcuterie · Cookbook" };

/**
 * Where the photography gets finished by hand.
 *
 * Two kinds of row. An ingredient, which is the picture used wherever nothing
 * more specific exists — and an arrangement, which is that ingredient cut and
 * laid out a particular way. Prosciutto ruffled, spiralled down a breadstick
 * and slumped over melon are three different photographs of the same packet,
 * and the board picks whichever matches the arrangement you chose.
 *
 * Only ingredients with more than one arrangement get arrangement rows. A
 * single-arrangement ingredient has nothing to tell apart: its one picture is
 * already that arrangement's picture.
 */
export default function PhotoDeskPage() {
  // How many curated themes reach for this ingredient. Doing the ones that land
  // on real boards first means the work shows up immediately rather than after
  // all 202 are done.
  const uses = new Map<string, number>();
  for (const t of THEMES) {
    for (const ids of Object.values(t.picks)) {
      for (const id of ids as string[]) uses.set(id, (uses.get(id) ?? 0) + 1);
    }
  }

  const rows: PhotoRow[] = ITEMS.map((i) => {
    const p = ITEM_PHOTOS[i.id];
    return {
      key: i.id,
      itemId: i.id,
      id: i.id,
      name: i.name,
      cat: i.cat,
      motif: i.motif,
      score: p?.score ?? 0,
      title: p?.title ?? "",
      detail: p?.detail ?? "",
      verified: VERIFIED_PHOTOS.has(i.id),
      uses: uses.get(i.id) ?? 0,
      arrangements: photographableCuts(i).map((c) => ({
        key: photoKey(i.id, c.name),
        itemId: i.id,
        id: photoKey(i.id, c.name),
        name: c.name,
        cat: i.cat,
        // The arrangement's own motif is how the board will draw it, so the
        // preview under this row matches what the picture will sit in.
        motif: c.motif ?? i.motif,
        score: 0,
        title: "",
        detail: "",
        verified: false,
        uses: 0,
        how: c.how,
        parentName: i.name,
        arrangements: [],
      })),
    };
  }).sort(
    (a, b) =>
      Number(a.verified) - Number(b.verified) ||
      b.uses - a.uses ||
      a.name.localeCompare(b.name),
  );

  const live = rows.filter((r) => r.verified).length;
  const arrangements = rows.reduce((n, r) => n + r.arrangements.length, 0);

  return (
    <div className="max-w-[1180px] mx-auto px-6 py-10">
      <h1 className="text-[26px] tracking-[-0.01em] mb-1">Ingredient photos</h1>
      <p className="text-[13px] text-text-secondary leading-[1.6] max-w-[70ch] mb-8">
        <span className="text-text">{live}</span> of {rows.length} ingredients are showing a real photo on
        the board. The rest are drawn — the automatic fetch pulled something for most of them, but on the ones
        checked so far only about one in seven was both the right subject and cleanly cut out, so nothing goes
        live until it has been looked at. Most wanted first: the ingredients the curated themes actually use.
        Paste a URL or upload a file and that ingredient goes live immediately. Pictures are stored exactly as
        you supply them — nothing is cut out or recoloured — and the board frames them with the zone shape, so
        a PNG that already has a transparent background works best.{" "}
        <Link href="/charcuterie/studio" className="tlink">
          Back to the studio
        </Link>
      </p>
      <p className="text-[13px] text-text-secondary leading-[1.6] max-w-[70ch] mb-8">
        <span className="text-text">{arrangements}</span>{' '}
        arrangements can take a picture of their own — prosciutto ruffled looks nothing like
        prosciutto spiralled down a breadstick, and the board uses whichever one you chose. An arrangement with
        no picture of its own falls back to its ingredient&rsquo;s, so there is no gap to fill before a board
        looks right.
      </p>
      <PhotoDesk rows={rows} />
    </div>
  );
}
