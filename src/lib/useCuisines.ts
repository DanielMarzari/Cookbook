'use client';

import { useEffect, useState } from 'react';
import { api } from './api-client';
import { splitCuisines } from './cuisine';

/**
 * The cuisines you actually have, and nothing else.
 *
 * This used to be a list of twenty-five defaults plus whatever the recipes
 * added, which meant the filter row offered Ethiopian, Korean and Vietnamese
 * to a cookbook containing none of them — twenty dead ends to read past to
 * find the six that do something. The vocabulary now comes from the recipes,
 * so the row is a description of the collection rather than a wishlist.
 *
 * New ones are written on a recipe (there is a free-text box beside the
 * picker), and appear here as soon as one exists.
 */
export function useCuisines() {
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [hasFusion, setHasFusion] = useState(false);

  useEffect(() => {
    let live = true;
    api.recipes
      .list()
      .then((recipes) => {
        if (!recipes || !live) return;
        // Case-insensitive, but keep the spelling the recipes actually use.
        const seen = new Map<string, string>();
        // A fusion recipe contributes each of its traditions, not the pair.
        let fusion = false;
        for (const r of recipes) {
          const list = splitCuisines(r.cuisine_type);
          if (list.length > 1) fusion = true;
          for (const c of list) {
            if (!seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c);
          }
        }
        setCuisines([...seen.values()].sort((a, b) => a.localeCompare(b)));
        setHasFusion(fusion);
      })
      .catch(() => {
        // An empty row is better than a page that fell over.
      });
    return () => {
      live = false;
    };
  }, []);

  return { cuisines, hasFusion };
}
