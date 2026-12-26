import type { DraftPayload } from '@/lib/drafts';
import type { InstructionStep, Source } from '@/lib/types';
import type { FamilyMember } from '@/lib/variations';
import {
  Recipe,
  RecipeIngredient,
  Ingredient,
  Tag,
  Collection,
  GroceryList,
  GroceryListItem,
  Technique,
  UserTechniqueSkill,
  RecipeTag,
  CookLog,
  MealPlanEntry,
  RecipePhoto
} from './types';

// Meal plan entry joined with its recipe's title/image (as returned by GET /api/meal-plan).
export type MealPlanEntryWithRecipe = MealPlanEntry & {
  recipe_title: string | null;
  recipe_image_url: string | null;
};

interface FetchOptions {
  method?: string;
  body?: any;
  /** Abort the request when the caller stops caring — a tab change, a navigation.
   *  Routes that honour it stop working too, rather than finishing into the void. */
  signal?: AbortSignal;
}

async function fetchJson<T>(url: string, options?: FetchOptions): Promise<T> {
  const response = await fetch(url, {
    method: options?.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: options?.body ? JSON.stringify(options.body) : undefined,
    signal: options?.signal,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`API error: ${error}`);
  }

  return response.json();
}

export const api = {
  recipes: {
    list: (filters?: any) => {
      const params = new URLSearchParams();
      if (filters?.search) params.append('search', filters.search);
      if (filters?.cuisine) params.append('cuisine', filters.cuisine);
      if (filters?.craft) params.append('craft', filters.craft);
      if (filters?.mine) params.append('mine', '1');
      if (filters?.signature) params.append('signature', '1');
      if (filters?.difficulty) params.append('difficulty', filters.difficulty);
      if (filters?.maxTime) params.append('maxTime', filters.maxTime);
      const queryString = params.toString();
      return fetchJson<Recipe[]>(`/api/recipes${queryString ? '?' + queryString : ''}`);
    },
    get: (id: string) => fetchJson<Recipe>(`/api/recipes/${id}`),
    create: (data: Partial<Recipe>) => fetchJson<Recipe>('/api/recipes', { method: 'POST', body: data }),
    update: (id: string, data: Partial<Recipe>) => fetchJson<Recipe>(`/api/recipes/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/recipes/${id}`, { method: 'DELETE' }),
    duplicate: (id: string, title?: string) =>
      fetchJson<Recipe>(`/api/recipes/${id}/duplicate`, { method: 'POST', body: title ? { title } : {} }),
    branch: (id: string, title?: string, label?: string) =>
      fetchJson<Recipe>(`/api/recipes/${id}/duplicate`, { method: 'POST', body: { asVariation: true, title, label } }),
    archiveList: () =>
      fetchJson<{ entries: { id: number; recipe_id: string; title: string; reason: string; created_at: string; expires_at: string }[] }>('/api/recipes/archive'),
    archiveRestore: (archiveId: number) =>
      fetchJson<{ ok: boolean; recipeId: string }>('/api/recipes/archive', { method: 'POST', body: { archiveId } }),
    family: (id: string) =>
      fetchJson<{
        base: FamilyMember & {
          ingredients: { name: string; quantity: number; unit: string; section: string | null }[];
          instructions: InstructionStep[];
          changedKeys: string[];
        };
        baseIngredients: { name: string; quantity: number; unit: string; section: string | null }[];
        variations: (FamilyMember & {
          ingredients: { name: string; quantity: number; unit: string; section: string | null; ingredient_id: string | null; custom_calories: number | null; custom_protein: number | null; custom_carbs: number | null; custom_fat: number | null }[];
          instructions: InstructionStep[];
          diff: {
            added: { name: string; quantity: number; unit: string }[];
            removed: { name: string; quantity: number; unit: string }[];
            changed: { from: { name: string; quantity: number; unit: string }; to: { name: string; quantity: number; unit: string } }[];
          };
          changedKeys: string[];
          summary: string;
        })[];
        isBranched: boolean;
        count: number;
      }>(`/api/recipes/${id}/family`),
    getDraft: (id: string) =>
      fetchJson<{ draft: DraftPayload | null; current: DraftPayload }>(`/api/recipes/${id}/draft`),
    saveDraft: (id: string, payload: DraftPayload) =>
      fetchJson<{ ok: boolean }>(`/api/recipes/${id}/draft`, { method: 'PUT', body: payload }),
    discardDraft: (id: string) => fetch(`/api/recipes/${id}/draft`, { method: 'DELETE' }),
    commitDraft: (id: string, mode: 'update' | 'branch', title?: string, label?: string) =>
      fetchJson<{ mode: string; recipe: Recipe }>(`/api/recipes/${id}/draft`, {
        method: 'POST',
        body: { mode, title, label },
      }),
    adopt: (id: string, childId: string, label?: string) =>
      fetchJson<{ ok: boolean; baseId: string; child: string; broughtCount: number; brought: string[] }>(`/api/recipes/${id}/adopt`, { method: 'POST', body: { childId, label } }),
    detach: (id: string, childId: string) =>
      fetchJson<{ ok: boolean; detached: boolean }>(`/api/recipes/${id}/adopt`, { method: 'POST', body: { childId, detach: true } }),
    // What a branch is called inside its family — the word on the version chip,
    // not the recipe's title. '' clears it.
    setLabel: (id: string, label: string) =>
      fetchJson<{ ok: boolean; id: string; title: string; label: string | null }>(
        `/api/recipes/${id}/label`,
        { method: 'POST', body: { label } }
      ),
    promoteSection: (id: string, section: string, title?: string) =>
      fetchJson<{ recipe: Recipe; movedIngredients: number; movedSteps: number }>(
        `/api/recipes/${id}/promote-section`,
        { method: 'POST', body: { section, title } }
      ),
  },

  sources: {
    list: () => fetchJson<{ sources: Source[] }>('/api/sources'),
    create: (name: string, kind?: string, featured?: boolean) =>
      fetchJson<{ source: Source; created: boolean }>('/api/sources', { method: 'POST', body: { name, kind, featured } }),
    update: (patch: { id: string; name?: string; kind?: string; featured?: boolean; mergeInto?: string }) =>
      fetchJson<{ source?: Source; merged?: boolean }>('/api/sources', { method: 'PATCH', body: patch }),
  },

  flavor: {
    wheel: () =>
      fetchJson<{
        categories: { name: string; count: number }[];
        ingredients: { id: number; name: string; category: string }[];
      }>('/api/flavor/wheel'),
    pairings: (id: number) =>
      fetchJson<{
        id: number;
        name: string;
        category: string;
        pairings: { id: number; name: string; category: string; shared: number; strength: number; notes: string[] }[];
      }>(`/api/flavor/pairings?id=${id}`),
    pairingsByName: (name: string) =>
      fetchJson<{
        id: number;
        name: string;
        category: string;
        pairings: { id: number; name: string; category: string; shared: number; strength: number; notes: string[] }[];
      }>(`/api/flavor/pairings?name=${encodeURIComponent(name)}`),
    notesList: () =>
      fetchJson<{
        families: string[];
        vocabulary: Record<string, string[]>;
        ingredients: { id: number; name: string; category: string }[];
      }>('/api/flavor/notes'),
    profile: (id: number) =>
      fetchJson<{
        id: number;
        name: string;
        category: string;
        activeNotes: number;
        families: { name: string; notes: { note: string; intensity: number }[] }[];
        strongest: { note: string; family: string; intensity: number }[];
      }>(`/api/flavor/notes?id=${id}`),
    harmonies: (id: number) =>
      fetchJson<{
        base: { id: number; name: string; category: string };
        baseNotes: { note: string; family: string; intensity: number }[];
        partners: { name: string; category: string; synergy: number; shared: number; dominantFamily: string | null; bridgeFamily: string | null }[];
        insightFamilies: string[];
      }>(`/api/flavor/harmonies?id=${id}`),
    compare: (a: string, b: string) =>
      fetchJson<{
        a: { id: number; name: string; category: string; activeNotes: number; families: { name: string; notes: { note: string; intensity: number }[] }[] };
        b: { id: number; name: string; category: string; activeNotes: number; families: { name: string; notes: { note: string; intensity: number }[] }[] };
        facets: { family: string; a: number; b: number }[];
        synergy: number;
        sharedCompounds: number;
        compoundNotes: string[];
        bridging: { note: string; family: string; intensity: number }[];
      }>(`/api/flavor/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
    lab: (ids: number[]) =>
      fetchJson<{
        members: { id: number; name: string }[];
        inNetwork: number;
        merged: { families: { name: string; notes: { note: string; intensity: number }[] }[]; activeNotes: number; strongest: { note: string; family: string; intensity: number }[] };
        harmony: number;
        complement: number;
        affinity: number;
        score: number;
        cuisine: { mix: { name: string; pct: number }[]; nudges: { name: string; add: string; delta: number }[] };
        tightestPairs: { a: string; b: string; harmony: number }[];
      }>('/api/flavor/lab', { method: 'POST', body: { ids } }),
    /** The slow half of the bench — see /api/flavor/next-adds. Pass a signal:
     *  abandoning it is what stops the server chewing on a plate you left. */
    nextAdds: (ids: number[], signal?: AbortSignal) =>
      fetchJson<{
        harmonyAdds: { name: string; noteId: number | null; fit: number; family: string | null; delta: number }[];
        complementAdds: { name: string; noteId: number | null; fit: number; family: string | null; delta: number }[];
        affinityAdds: { name: string; noteId: number | null; fit: number; family: string | null; delta: number }[];
      }>('/api/flavor/next-adds', { method: 'POST', body: { ids }, signal }),
    recipesForIngredient: (id: number) =>
      fetchJson<{ recipes: { id: string; title: string; image_url: string | null; cuisine: string | null }[] }>(`/api/flavor/recipes-for-ingredient?id=${id}`),
    recipesWeb: (names: string[]) =>
      fetchJson<{ recipes: { title: string; image: string; link: string; source: string; matched: string[]; missing: string[] }[] }>(`/api/flavor/recipes-web?ingredients=${encodeURIComponent(names.join(','))}`),
    relationship: (a: string, b: string) =>
      fetchJson<{
        a: { id: number; name: string; category: string; activeNotes: number; families: { name: string; notes: { note: string; intensity: number }[] }[] };
        b: { id: number; name: string; category: string; activeNotes: number; families: { name: string; notes: { note: string; intensity: number }[] }[] };
        affinity: number;
        sharedCompounds: number;
        compoundNotes: string[];
        harmony: number;
        proven: boolean;
        cooccur: number | null;
        bridges: { noteA: string; noteB: string; familyA: string; familyB: string; strength: number }[];
        complement: number;
        muddyRisk: boolean;
        complementWhy: string;
        facets: { family: string; a: number; b: number }[];
        recipes: { id: string; title: string; image_url: string | null; cuisine: string | null }[];
      }>(`/api/flavor/relationship?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
    recipesForPair: (a: number, b: number) =>
      fetchJson<{
        a: { id: number; name: string };
        b: { id: number; name: string };
        recipes: { id: string; title: string; image_url: string | null; cuisine: string | null }[];
      }>(`/api/flavor/recipes-for-pair?a=${a}&b=${b}`),
    recipeHarmonyList: () =>
      fetchJson<{ recipes: { id: string; title: string; image_url: string | null; mapped: number }[] }>('/api/flavor/recipe-harmony'),
    recipeHarmony: (recipeId: string) =>
      fetchJson<{
        recipe: { id: string; title: string; cuisine: string | null; image_url: string | null };
        ingredients: string[];
        proportions: { name: string; pct: number; grams: number | null }[];
        merged: { families: { name: string; notes: { note: string; intensity: number }[] }[]; activeNotes: number; strongest: { note: string; family: string; intensity: number }[] };
        harmony: number;
        harmonyByProportion: number;
        tightestPairs: { a: string; b: string; synergy: number }[];
        boost: { name: string; lift: number } | null;
      }>(`/api/flavor/recipe-harmony?recipe_id=${encodeURIComponent(recipeId)}`),
  },

  books: {
    list: () =>
      fetchJson<{ id: string; title: string; author: string | null; format: string; filename: string; size_bytes: number; page_count: number | null; cover: string | null; created_at: string }[]>('/api/books'),
    get: (id: string) =>
      fetchJson<{ id: string; title: string; author: string | null; format: string; filename: string; size_bytes: number; page_count: number | null; cover: string | null; created_at: string }>(`/api/books/${id}`),
    delete: (id: string) => fetch(`/api/books/${id}`, { method: 'DELETE' }),
    setCover: (id: string, cover: string) => fetch(`/api/books/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cover }) }),
    fileUrl: (id: string) => `/api/books/${id}/file`,
  },

  farms: {
    states: () => fetchJson<{ states: { state: string; count: number }[] }>('/api/farms'),
    byState: (state: string) =>
      fetchJson<{
        state: string; detected: boolean;
        farms: { id: number; name: string; category: string; state: string; city: string | null; street: string | null; zip: string | null; phone: string | null; website: string | null; lat: number; lng: number }[];
        categories: { category: string; count: number }[];
      }>(`/api/farms?state=${encodeURIComponent(state)}`),
    near: (lat: number, lng: number) =>
      fetchJson<{
        state: string; detected: boolean;
        farms: { id: number; name: string; category: string; state: string; city: string | null; street: string | null; zip: string | null; phone: string | null; website: string | null; lat: number; lng: number }[];
        categories: { category: string; count: number }[];
      }>(`/api/farms?lat=${lat}&lng=${lng}`),
  },

  recipeIngredients: {
    list: (recipeId?: string) => {
      const params = recipeId ? `?recipe_id=${recipeId}` : '';
      return fetchJson<RecipeIngredient[]>(`/api/recipe-ingredients${params}`);
    },
    get: (id: string) => fetchJson<RecipeIngredient>(`/api/recipe-ingredients/${id}`),
    // Accepts a single ingredient or a batch; the route handles both shapes.
    create: (data: Partial<RecipeIngredient> | Partial<RecipeIngredient>[]) =>
      fetchJson<RecipeIngredient | RecipeIngredient[]>('/api/recipe-ingredients', { method: 'POST', body: data }),
    update: (id: string, data: Partial<RecipeIngredient>) => fetchJson<RecipeIngredient>(`/api/recipe-ingredients/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/recipe-ingredients/${id}`, { method: 'DELETE' }),
    deleteByRecipeId: (recipeId: string) => fetch(`/api/recipe-ingredients?recipe_id=${recipeId}`, { method: 'DELETE' }),
    // Point every recipe_ingredients row with a matching name at a library ingredient.
    linkByName: (name: string, ingredientId: string) =>
      fetchJson<{ success: boolean; updated: number }>('/api/recipe-ingredients', {
        method: 'PATCH',
        body: { name, ingredient_id: ingredientId },
      }),
  },

  ingredients: {
    list: () => fetchJson<Ingredient[]>('/api/ingredients'),
    get: (id: string) => fetchJson<Ingredient>(`/api/ingredients/${id}`),
    create: (data: Partial<Ingredient>) => fetchJson<Ingredient>('/api/ingredients', { method: 'POST', body: data }),
    update: (id: string, data: Partial<Ingredient>) => fetchJson<Ingredient>(`/api/ingredients/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/ingredients/${id}`, { method: 'DELETE' }),
  },

  tags: {
    list: () => fetchJson<Tag[]>('/api/tags'),
    get: (id: string) => fetchJson<Tag>(`/api/tags/${id}`),
    create: (data: Partial<Tag>) => fetchJson<Tag>('/api/tags', { method: 'POST', body: data }),
    update: (id: string, data: Partial<Tag>) => fetchJson<Tag>(`/api/tags/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/tags/${id}`, { method: 'DELETE' }),
  },

  recipeTags: {
    list: (recipeId?: string) => {
      const params = recipeId ? `?recipe_id=${recipeId}` : '';
      return fetchJson<RecipeTag[]>(`/api/recipe-tags${params}`);
    },
    create: (data: Partial<RecipeTag>) => fetchJson<RecipeTag>('/api/recipe-tags', { method: 'POST', body: data }),
    delete: (recipeId: string, tagId: string) => fetch(`/api/recipe-tags?recipe_id=${recipeId}&tag_id=${tagId}`, { method: 'DELETE' }),
  },

  collections: {
    list: () => fetchJson<Collection[]>('/api/collections'),
    get: (id: string) => fetchJson<Collection>(`/api/collections/${id}`),
    create: (data: Partial<Collection>) => fetchJson<Collection>('/api/collections', { method: 'POST', body: data }),
    update: (id: string, data: Partial<Collection>) => fetchJson<Collection>(`/api/collections/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/collections/${id}`, { method: 'DELETE' }),
  },

  collectionRecipes: {
    list: (collectionId?: string) => {
      const params = collectionId ? `?collection_id=${collectionId}` : '';
      return fetchJson<any[]>(`/api/collection-recipes${params}`);
    },
    create: (data: any) => fetchJson<any>('/api/collection-recipes', { method: 'POST', body: data }),
    delete: (collectionId: string, recipeId: string) => fetch(`/api/collection-recipes?collection_id=${collectionId}&recipe_id=${recipeId}`, { method: 'DELETE' }),
  },

  groceryLists: {
    list: () => fetchJson<GroceryList[]>('/api/grocery-lists'),
    get: (id: string) => fetchJson<GroceryList>(`/api/grocery-lists/${id}`),
    create: (data: Partial<GroceryList>) => fetchJson<GroceryList>('/api/grocery-lists', { method: 'POST', body: data }),
    update: (id: string, data: Partial<GroceryList>) => fetchJson<GroceryList>(`/api/grocery-lists/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/grocery-lists/${id}`, { method: 'DELETE' }),
  },

  groceryListItems: {
    list: (listId?: string) => {
      const params = listId ? `?list_id=${listId}` : '';
      return fetchJson<GroceryListItem[]>(`/api/grocery-list-items${params}`);
    },
    get: (id: string) => fetchJson<GroceryListItem>(`/api/grocery-list-items/${id}`),
    create: (data: Partial<GroceryListItem>) => fetchJson<GroceryListItem>('/api/grocery-list-items', { method: 'POST', body: data }),
    update: (id: string, data: Partial<GroceryListItem>) => fetchJson<GroceryListItem>(`/api/grocery-list-items/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/grocery-list-items/${id}`, { method: 'DELETE' }),
  },

  techniques: {
    list: () => fetchJson<Technique[]>('/api/techniques'),
    get: (slug: string) => fetchJson<Technique>(`/api/techniques/${slug}`),
    create: (data: Partial<Technique>) => fetchJson<Technique>('/api/techniques', { method: 'POST', body: data }),
    update: (id: string, data: Partial<Technique>) => fetchJson<Technique>(`/api/techniques/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/techniques/${id}`, { method: 'DELETE' }),
  },

  recipePhotos: {
    list: (recipeId: string) => fetchJson<RecipePhoto[]>(`/api/recipe-photos?recipe_id=${recipeId}`),
    create: (data: { recipe_id: string; url: string; sort_order?: number }) =>
      fetchJson<RecipePhoto>('/api/recipe-photos', { method: 'POST', body: data }),
    delete: (id: string) => fetch(`/api/recipe-photos?id=${id}`, { method: 'DELETE' }),
  },

  cookLogs: {
    list: (recipeId?: string) => {
      const params = recipeId ? `?recipe_id=${recipeId}` : '';
      return fetchJson<CookLog[]>(`/api/cook-logs${params}`);
    },
    create: (data: Partial<CookLog>) => fetchJson<CookLog>('/api/cook-logs', { method: 'POST', body: data }),
    update: (data: Partial<CookLog> & { id: string }) =>
      fetchJson<CookLog>('/api/cook-logs', { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/cook-logs?id=${id}`, { method: 'DELETE' }),
  },

  mealPlan: {
    list: (start?: string, end?: string) => {
      const params = start && end ? `?start=${start}&end=${end}` : '';
      return fetchJson<MealPlanEntryWithRecipe[]>(`/api/meal-plan${params}`);
    },
    create: (data: Partial<MealPlanEntry>) => fetchJson<MealPlanEntry>('/api/meal-plan', { method: 'POST', body: data }),
    delete: (id: string) => fetch(`/api/meal-plan?id=${id}`, { method: 'DELETE' }),
  },

  userTechniqueSkills: {
    list: () => fetchJson<UserTechniqueSkill[]>('/api/user-technique-skills'),
    get: (id: string) => fetchJson<UserTechniqueSkill>(`/api/user-technique-skills/${id}`),
    getByTechnique: (techniqueId: string) => fetchJson<UserTechniqueSkill>(`/api/user-technique-skills?technique_id=${techniqueId}`),
    create: (data: Partial<UserTechniqueSkill>) => fetchJson<UserTechniqueSkill>('/api/user-technique-skills', { method: 'POST', body: data }),
    update: (id: string, data: Partial<UserTechniqueSkill>) => fetchJson<UserTechniqueSkill>(`/api/user-technique-skills/${id}`, { method: 'PUT', body: data }),
    delete: (id: string) => fetch(`/api/user-technique-skills/${id}`, { method: 'DELETE' }),
  },
};
