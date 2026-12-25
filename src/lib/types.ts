// Instruction step in a recipe
export interface InstructionStep {
  step_number: number;
  text: string;
  timer_minutes?: number;
  timer_label?: string;
  section?: string; // which part of the dish this step belongs to ("Shells", "Filling")
}

// Nutrition information
export interface NutritionInfo {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
}

// Ingredient database
export interface Ingredient {
  id: string;
  name: string;
  brand?: string;
  category: string;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g: number;
  sugar_per_100g: number;
  sodium_per_100g: number;
  custom_nutrition?: Record<string, any>;
  image_url?: string;
  barcode?: string;
  fdc_id?: string;
  aliases?: string[];
  /** What one of a countable unit weighs, in grams: { piece: 50, stick: 113 }. */
  unit_grams?: Record<string, number> | null;
  /** What a US cup of this weighs, in grams — flour 125, water 237, cereal 28. */
  cup_grams?: number | null;
  is_custom: boolean;
  created_at: string;
  updated_at: string;
}

// Recipe ingredient with quantities
export interface RecipeIngredient {
  id: string;
  recipe_id: string;
  ingredient_id: string | null;
  name: string;
  quantity: number;
  unit: string;
  notes?: string;
  order_index: number;
  section?: string; // which part of the dish this belongs to ("Shells", "Filling")
  child_recipe_id?: string | null; // set when this "ingredient" is another recipe
  custom_calories?: number;
  custom_protein?: number;
  custom_carbs?: number;
  custom_fat?: number;
}

// Tag for recipes
export interface Tag {
  id: string;
  name: string;
  type: 'cuisine' | 'dietary' | 'meal_type' | 'difficulty' | 'season' | 'technique' | 'custom';
  color: string;
}

// Recipe to tag mapping
export interface RecipeTag {
  recipe_id: string;
  tag_id: string;
  auto_generated: boolean;
}

// Main recipe type
export interface Recipe {
  id: string;
  title: string;
  description?: string;
  image_url?: string;
  cuisine_type: string;
  origin?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  prep_time_minutes: number;
  cook_time_minutes: number;
  total_time_minutes: number;
  servings: number;
  instructions: InstructionStep[];
  source_url?: string;
  source_name?: string;
  source_author?: string;
  source_type?: string;
  is_favorite: boolean;
  notes?: string; // free-form notes about the recipe, shown after the method
  // What one batch makes ("2 cups"), so this recipe can be used as an ingredient
  // in another and scaled to the amount actually called for.
  yield_quantity?: number;
  yield_unit?: string;
  parent_recipe_id?: string | null; // set on a variation; null/absent on a base
  // The recipe this one was made from, in whichever direction it travelled: on
  // a copy received through a share it names the original; on a version sent
  // back it names the copy. Always "the recipe this one was made from".
  origin_recipe_id?: string | null;
  variation_of_label?: string | null; // the short label for a branch, e.g. "honey"
  variation_count?: number; // bases only: how many variations hang off this recipe
  meal_type?: string | null; // breakfast / dinner / hors d'oeuvre …
  craft?: string | null;     // Baking / Sweets / Mains — what kind of cooking, not where from
  is_mine?: number | boolean | null; // you wrote this one, rather than saved it
  menu_name?: string | null; // what it's called on a menu, if that differs from the recipe title
  source_id?: string | null; // which source this came from (controlled vocabulary)
  source_featured?: number | null; // joined from sources: does its source lead the shelf
  source_label?: string | null; // joined from sources: its display name
  source?: Source | null; // the full source row, on single-recipe reads
  status?: 'new' | 'testing' | 'approved' | 'archived';
  /**
   * A dish you'd cook for someone you want to impress.
   *
   * Its own flag rather than a status, because it answers a different question.
   * A signature dish can still be in testing — you are allowed to be working on
   * your best recipe.
   */
  is_signature?: boolean;
  image_rotation?: number;
  image_position?: string; // CSS object-position for the main photo, e.g. "50% 30%"
  image_zoom?: number; // scale factor for the main photo, default 1
  created_at: string;
  updated_at: string;
}

// An extra photo in a recipe's gallery (the cover stays on Recipe.image_url)
export interface RecipePhoto {
  id: string;
  recipe_id: string;
  url: string;
  sort_order: number;
  created_at: string;
}

// Cooking technique
export interface Technique {
  id: string;
  name: string;
  slug: string;
  category: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  description: string;
  content: string;
  image_urls: string[];
  video_url?: string;
  tips: string[];
  related_techniques: string[];
  created_at: string;
}

// User technique skill tracking
export interface UserTechniqueSkill {
  id: string;
  technique_id: string;
  skill_level: 'learning' | 'comfortable' | 'confident' | 'mastered';
  notes?: string;
  updated_at: string;
}

// Recipe collection
export interface Collection {
  id: string;
  name: string;
  description?: string;
  subtitle?: string;
  image_url?: string;
  cover_image_url?: string;
  color: string;
  auto_filter_field?: string; // 'cuisine_type' | 'source_name' | 'source_author'
  auto_filter_value?: string;
  created_at: string;
}

// Grocery list
export interface GroceryList {
  id: string;
  name: string;
  created_at: string;
}

// Grocery list item
export interface GroceryListItem {
  id: string;
  list_id: string;
  ingredient_id?: string;
  recipe_id?: string;
  name: string;
  quantity: number;
  unit: string;
  checked: boolean;
  category: string;
  created_at: string;
}

// A cooking journal entry for a recipe
/** One ingredient you'd measure differently next time. */
export interface CookAdjustment {
  name: string;
  /** The unit the recipe uses. Kept so the change still reads if the recipe moves. */
  unit: string;
  /** What the recipe says. */
  was: number;
  /** What you actually used, or would use next time. Zero means you left it out. */
  used: number;
  /** The unit you measured in, when it differs from the recipe's. */
  usedUnit?: string;
}

export interface CookLog {
  id: string;
  recipe_id: string;
  cooked_at: string;
  rating?: number;
  notes?: string;
  photo_url?: string;
  /** Quantities you'd change, recorded against this cook rather than the recipe. */
  adjustments?: CookAdjustment[];
  created_at: string;
}

// A recipe assigned to a date + meal slot in the meal planner
export interface MealPlanEntry {
  id: string;
  date: string; // YYYY-MM-DD
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  recipe_id: string;
  created_at: string;
}

// Filter options for recipes
/** Where a recipe has got to. Per row, so each branch has its own. */
export type RecipeStatus = 'new' | 'testing' | 'approved' | 'archived';

export interface RecipeFilters {
  search: string;
  cuisine: string | null;
  /** The craft axis — baking, sweets, mains. Combines with cuisine. */
  craft: string | null;
  /** Your own recipes. Not a cuisine, but it sits in that row because it is
   *  the same question: whose is this. */
  mine: boolean;
  /** The dishes you'd cook for someone — your signature menu. */
  signature: boolean;
  dietary: string[];
  difficulty: string | null;
  maxTime: number | null;
}

// Where a recipe came from, as a controlled list rather than free text.
export interface Source {
  id: string;
  name: string;
  kind: string | null;
  featured: number;
  recipe_count?: number;
}
