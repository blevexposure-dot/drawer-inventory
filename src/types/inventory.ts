export type ItemCondition = "New" | "Good" | "Worn" | "Needs Restock" | "Damaged";

export type ToolLinkType =
  | "Manual"
  | "Reorder"
  | "Spec Sheet"
  | "Video"
  | "Warranty"
  | "Other";

export interface DrawerPhotoLayer {
  id: string;
  drawer_id: string;
  layer_label: string;
  layer_order: number;
  photo_url: string;
  caption: string;
  created_at: string;
}

export interface ItemPhotoLayer {
  id: string;
  label: string;
  url: string;
}

export interface ToolLink {
  id: string;
  item_id?: string;
  label: string;
  url: string;
  link_type: ToolLinkType;
  created_at?: string;
}

export interface Drawer {
  id: string;
  code: string;
  name: string;
  compartment: string;
  location: string;
  zone: string;
  description: string;
  cover_photo_url: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: string;
  drawer_id: string;
  name: string;
  sku: string;
  category: string;
  quantity: number;
  unit: string;
  min_quantity: number;
  condition: ItemCondition;
  notes: string;
  photo_url: string | null;
  extra_photos: ItemPhotoLayer[];
  links: ToolLink[];
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface ActivityEntry {
  id: string;
  drawer_id: string | null;
  item_id: string | null;
  drawer_code: string;
  action: string;
  summary: string;
  device_label: string;
  created_at: string;
}

export interface DrawerWithItems extends Drawer {
  items: InventoryItem[];
  photo_layers: DrawerPhotoLayer[];
  itemCount: number;
  totalQuantity: number;
  lowStockCount: number;
}

export interface DrawerNavSummary {
  id: string;
  code: string;
  name: string;
  compartment: string;
  zone: string;
  itemCount: number;
}

export interface DrawerDetailPayload {
  drawer: DrawerWithItems;
  prevCode: string | null;
  nextCode: string | null;
  position: number;
  totalDrawers: number;
  allDrawers: DrawerNavSummary[];
  backendMode: "supabase" | "local";
}

export interface CreateDrawerInput {
  code: string;
  name: string;
  compartment?: string;
  location?: string;
  zone?: string;
  description?: string;
  cover_photo_url?: string | null;
  sort_order?: number;
}

export interface UpdateDrawerInput {
  code?: string;
  name?: string;
  compartment?: string;
  location?: string;
  zone?: string;
  description?: string;
  cover_photo_url?: string | null;
  sort_order?: number;
}

export interface CreateDrawerPhotoInput {
  layer_label: string;
  photo_url: string;
  caption?: string;
  layer_order?: number;
}

export interface CreateItemInput {
  drawer_id: string;
  name: string;
  sku?: string;
  category?: string;
  quantity?: number;
  unit?: string;
  min_quantity?: number;
  condition?: ItemCondition;
  notes?: string;
  photo_url?: string | null;
  extra_photos?: ItemPhotoLayer[];
  links?: Omit<ToolLink, "id" | "item_id" | "created_at">[];
  tags?: string[];
  device_label?: string;
}

export interface UpdateItemInput {
  drawer_id?: string;
  name?: string;
  sku?: string;
  category?: string;
  quantity?: number;
  unit?: string;
  min_quantity?: number;
  condition?: ItemCondition;
  notes?: string;
  photo_url?: string | null;
  extra_photos?: ItemPhotoLayer[];
  links?: Omit<ToolLink, "id" | "item_id" | "created_at">[];
  tags?: string[];
  device_label?: string;
}
