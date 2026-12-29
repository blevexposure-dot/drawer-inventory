import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type {
  ActivityEntry,
  Drawer,
  DrawerPhotoLayer,
  InventoryItem,
} from "@/types/inventory";

export interface LocalDatabase {
  drawers: Drawer[];
  drawer_photos: DrawerPhotoLayer[];
  items: InventoryItem[];
  activity: ActivityEntry[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "drawer-index-data")
  : path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "local-inventory.json");
let memoryCache: LocalDatabase | null = null;

function createSeedDatabase(): LocalDatabase {
  const now = new Date();
  const minsAgo = (m: number) =>
    new Date(now.getTime() - m * 60_000).toISOString();

  const d1 = "11111111-1111-4111-8111-111111111101";
  const d2 = "11111111-1111-4111-8111-111111111102";
  const d3 = "11111111-1111-4111-8111-111111111103";
  const d4 = "11111111-1111-4111-8111-111111111104";

  const drawers: Drawer[] = [
    {
      id: d1,
      code: "DS1-D1",
      name: "Power Tools & Electrical Diagnostics",
      compartment: "Bay 1 · Front Vertical",
      location: "Drawer 1 (Dual-Layer Foam)",
      zone: "Driver Side",
      description:
        "Cordless 20V impact driver, True-RMS multimeter, insulated strippers, and spare battery packs organized in stacked removable trays.",
      cover_photo_url: "/demo/truck-power-layer.jpg",
      sort_order: 1,
      created_at: minsAgo(240),
      updated_at: minsAgo(11),
    },
    {
      id: d2,
      code: "DS1-D2",
      name: "Precision Drivers, Calipers & Hex Keys",
      compartment: "Bay 1 · Front Vertical",
      location: "Drawer 2 (Mid)",
      zone: "Driver Side",
      description:
        "Anodized driver set, 150mm digital vernier caliper, ball-end brass hex keys, and ceramic ESD tweezers.",
      cover_photo_url: "/demo/precision-tools.jpg",
      sort_order: 2,
      created_at: minsAgo(220),
      updated_at: minsAgo(42),
    },
    {
      id: d3,
      code: "PS1-D1",
      name: "M3 Stainless Fasteners & Brass Inserts",
      compartment: "Bay 1 · Front Horizontal",
      location: "Drawer 1 (Divider Tray)",
      zone: "Passenger Side",
      description:
        "304 stainless M3 socket head cap screws (6mm–20mm), knurled brass heat-set inserts, locknuts, and split washers.",
      cover_photo_url: "/demo/fasteners.jpg",
      sort_order: 3,
      created_at: minsAgo(200),
      updated_at: minsAgo(9),
    },
    {
      id: d4,
      code: "RB-D1",
      name: "Field Cables, Hubs & Diagnostic Adapters",
      compartment: "Rear Slide-Out Bed",
      location: "Drawer 1 (Left Side)",
      zone: "Rear Bed",
      description:
        "Shielded patch cables, 7-in-1 USB-C field diagnostic hubs, TRS/BNC adapters, and UHS-II data logger SD cards.",
      cover_photo_url: "/demo/audio-adapters.jpg",
      sort_order: 4,
      created_at: minsAgo(180),
      updated_at: minsAgo(68),
    },
  ];

  const drawer_photos: DrawerPhotoLayer[] = [
    {
      id: "33333333-3333-4333-8333-333333333101",
      drawer_id: d1,
      layer_label: "Layer 1 · Lower Foam Cutout",
      layer_order: 1,
      photo_url: "/demo/truck-power-layer.jpg",
      caption: "20V impact driver, multimeter, spare 5.0Ah packs, and VDE wire strippers.",
      created_at: minsAgo(238),
    },
    {
      id: "33333333-3333-4333-8333-333333333102",
      drawer_id: d1,
      layer_label: "Layer 2 · Top Removable Tray",
      layer_order: 2,
      photo_url: "/demo/electronics.jpg",
      caption: "Lift-out upper organizer tray with controllers, OLED modules, and USB-C cables.",
      created_at: minsAgo(236),
    },
    {
      id: "33333333-3333-4333-8333-333333333103",
      drawer_id: d1,
      layer_label: "Compartment Exterior",
      layer_order: 3,
      photo_url: "/demo/truck-bay-exterior.jpg",
      caption: "Driver Side Bay 1 open showing QR-labeled aluminum drawer pulls.",
      created_at: minsAgo(235),
    },
    {
      id: "33333333-3333-4333-8333-333333333201",
      drawer_id: d2,
      layer_label: "Layer 1 · Foam Insert",
      layer_order: 1,
      photo_url: "/demo/precision-tools.jpg",
      caption: "Precision screwdrivers, digital caliper, hex keys, and ceramic tweezers.",
      created_at: minsAgo(219),
    },
    {
      id: "33333333-3333-4333-8333-333333333202",
      drawer_id: d2,
      layer_label: "Compartment Exterior",
      layer_order: 2,
      photo_url: "/demo/truck-bay-exterior.jpg",
      caption: "Driver Side Bay 1 second aluminum pull-out drawer.",
      created_at: minsAgo(218),
    },
    {
      id: "33333333-3333-4333-8333-333333333301",
      drawer_id: d3,
      layer_label: "Layer 1 · Divider Bin Map",
      layer_order: 1,
      photo_url: "/demo/fasteners.jpg",
      caption: "Labeled bin layout for M3 socket cap screws, inserts, nuts, and washers.",
      created_at: minsAgo(199),
    },
    {
      id: "33333333-3333-4333-8333-333333333401",
      drawer_id: d4,
      layer_label: "Layer 1 · Cable & Hub Tray",
      layer_order: 1,
      photo_url: "/demo/audio-adapters.jpg",
      caption: "Coiled patch leads, USB-C hubs, adapters, and labeled SD card cases.",
      created_at: minsAgo(179),
    },
  ];

  const items: InventoryItem[] = [
    {
      id: "22222222-2222-4222-8222-222222222101",
      drawer_id: d1,
      name: "20V Brushless Impact Driver",
      sku: "PWR-IMP-20V",
      category: "Power Tools",
      quantity: 1,
      unit: "unit",
      min_quantity: 1,
      condition: "Good",
      notes: '1/4" quick-release hex chuck. Lives in Layer 1 foam cutout.',
      photo_url: "/demo/truck-power-layer.jpg",
      extra_photos: [
        {
          id: "ep-101",
          label: "Bay Exterior",
          url: "/demo/truck-bay-exterior.jpg",
        },
      ],
      links: [
        {
          id: "lnk-101",
          label: "Owner Manual & Parts Diagram",
          url: "https://www.dewalt.com/support",
          link_type: "Manual",
        },
        {
          id: "lnk-102",
          label: "Replacement Belt Hook & Chuck",
          url: "https://www.grainger.com",
          link_type: "Reorder",
        },
      ],
      tags: ["cordless", "20v", "layer-1"],
      created_at: minsAgo(235),
      updated_at: minsAgo(14),
    },
    {
      id: "22222222-2222-4222-8222-222222222102",
      drawer_id: d1,
      name: "True-RMS Digital Multimeter",
      sku: "TST-DMM-RMS",
      category: "Electrical Testing",
      quantity: 1,
      unit: "unit",
      min_quantity: 1,
      condition: "Good",
      notes: "CAT III 600V rated with silicone probes. Check 10A fuse quarterly.",
      photo_url: "/demo/truck-power-layer.jpg",
      extra_photos: [],
      links: [
        {
          id: "lnk-103",
          label: "Calibration & Safety Spec Sheet",
          url: "https://www.fluke.com/en-us/support/manuals",
          link_type: "Spec Sheet",
        },
        {
          id: "lnk-104",
          label: "Fuse & Probe Replacement Kit",
          url: "https://www.grainger.com",
          link_type: "Reorder",
        },
      ],
      tags: ["multimeter", "diagnostics", "cat-iii"],
      created_at: minsAgo(230),
      updated_at: minsAgo(55),
    },
    {
      id: "22222222-2222-4222-8222-222222222103",
      drawer_id: d1,
      name: "5.0Ah Lithium Battery Pack",
      sku: "PWR-BAT-5AH",
      category: "Batteries",
      quantity: 3,
      unit: "packs",
      min_quantity: 2,
      condition: "Good",
      notes: "Rotate fresh packs from cab inverter charger every morning.",
      photo_url: null,
      extra_photos: [],
      links: [
        {
          id: "lnk-105",
          label: "Battery Warranty Registration",
          url: "https://www.dewalt.com/support/warranty",
          link_type: "Warranty",
        },
      ],
      tags: ["battery", "20v"],
      created_at: minsAgo(225),
      updated_at: minsAgo(90),
    },
    {
      id: "22222222-2222-4222-8222-222222222104",
      drawer_id: d1,
      name: "1000V Insulated Wire Stripper",
      sku: "ELC-STR-1KV",
      category: "Hand Tools",
      quantity: 1,
      unit: "pcs",
      min_quantity: 1,
      condition: "New",
      notes: "VDE rated 10–22 AWG. Stored bottom-right of Layer 1 foam.",
      photo_url: null,
      extra_photos: [],
      links: [],
      tags: ["vde", "electrical"],
      created_at: minsAgo(222),
      updated_at: minsAgo(110),
    },
    {
      id: "22222222-2222-4222-8222-222222222201",
      drawer_id: d2,
      name: "Anodized Precision Driver Set (9-pc)",
      sku: "TL-DRV-09",
      category: "Drivers",
      quantity: 1,
      unit: "set",
      min_quantity: 1,
      condition: "Good",
      notes: "PH000, PH00, T5, T6, T8, and slotted bits in shadow foam.",
      photo_url: "/demo/precision-tools.jpg",
      extra_photos: [],
      links: [
        {
          id: "lnk-201",
          label: "Bit Size Chart & Spec PDF",
          url: "https://www.wihatools.com",
          link_type: "Spec Sheet",
        },
      ],
      tags: ["precision", "torx"],
      created_at: minsAgo(215),
      updated_at: minsAgo(42),
    },
    {
      id: "22222222-2222-4222-8222-222222222202",
      drawer_id: d2,
      name: "Digital Vernier Caliper 150mm",
      sku: "TL-CAL-150",
      category: "Metrology",
      quantity: 1,
      unit: "unit",
      min_quantity: 1,
      condition: "Good",
      notes: "0.01mm resolution. Spare LR44 coin cell taped inside case.",
      photo_url: null,
      extra_photos: [],
      links: [
        {
          id: "lnk-202",
          label: "Zeroing & Calibration Guide",
          url: "https://www.mitutoyo.com/support/",
          link_type: "Manual",
        },
      ],
      tags: ["measuring", "metric"],
      created_at: minsAgo(210),
      updated_at: minsAgo(80),
    },
    {
      id: "22222222-2222-4222-8222-222222222203",
      drawer_id: d2,
      name: "Brass Metric Hex Key Set",
      sku: "TL-HEX-BR",
      category: "Wrenches",
      quantity: 1,
      unit: "set",
      min_quantity: 1,
      condition: "New",
      notes: "1.5mm to 6mm ball-end non-marring brass alloy keys.",
      photo_url: null,
      extra_photos: [],
      links: [],
      tags: ["hex", "metric"],
      created_at: minsAgo(208),
      updated_at: minsAgo(95),
    },
    {
      id: "22222222-2222-4222-8222-222222222301",
      drawer_id: d3,
      name: "M3 × 10mm Socket Head Cap Screw",
      sku: "FST-M3-10",
      category: "Screws",
      quantity: 85,
      unit: "pcs",
      min_quantity: 30,
      condition: "New",
      notes: "304 stainless steel, DIN 912 hex socket.",
      photo_url: "/demo/fasteners.jpg",
      extra_photos: [],
      links: [
        {
          id: "lnk-301",
          label: "McMaster-Carr Reorder (100-pk)",
          url: "https://www.mcmaster.com/socket-head-screws/",
          link_type: "Reorder",
        },
      ],
      tags: ["m3", "stainless"],
      created_at: minsAgo(195),
      updated_at: minsAgo(35),
    },
    {
      id: "22222222-2222-4222-8222-222222222302",
      drawer_id: d3,
      name: "M3 × 4.0mm Brass Heat-Set Inserts",
      sku: "FST-INS-M34",
      category: "Inserts",
      quantity: 18,
      unit: "pcs",
      min_quantity: 25,
      condition: "Needs Restock",
      notes: "Knurled inserts for field enclosures. Reorder 200-pack.",
      photo_url: null,
      extra_photos: [],
      links: [
        {
          id: "lnk-302",
          label: "Reorder 200-Pack (McMaster)",
          url: "https://www.mcmaster.com/heat-set-inserts/",
          link_type: "Reorder",
        },
        {
          id: "lnk-303",
          label: "Recommended Hole Diameter Chart",
          url: "https://www.mcmaster.com",
          link_type: "Spec Sheet",
        },
      ],
      tags: ["m3", "brass", "restock"],
      created_at: minsAgo(190),
      updated_at: minsAgo(9),
    },
    {
      id: "22222222-2222-4222-8222-222222222303",
      drawer_id: d3,
      name: "M3 Nyloc Locknut",
      sku: "FST-NUT-M3L",
      category: "Nuts",
      quantity: 64,
      unit: "pcs",
      min_quantity: 25,
      condition: "New",
      notes: "Nylon-collar vibration-resistant locknuts for vehicle mounts.",
      photo_url: null,
      extra_photos: [],
      links: [],
      tags: ["m3", "nyloc"],
      created_at: minsAgo(188),
      updated_at: minsAgo(120),
    },
    {
      id: "22222222-2222-4222-8222-222222222401",
      drawer_id: d4,
      name: "Braided Shielded XLR Lead (2m)",
      sku: "AV-XLR-2M",
      category: "Cables",
      quantity: 2,
      unit: "cables",
      min_quantity: 2,
      condition: "Good",
      notes: "Neutrik connectors, velcro tied in rear slide-out tray.",
      photo_url: "/demo/audio-adapters.jpg",
      extra_photos: [],
      links: [],
      tags: ["xlr", "shielded"],
      created_at: minsAgo(175),
      updated_at: minsAgo(68),
    },
    {
      id: "22222222-2222-4222-8222-222222222402",
      drawer_id: d4,
      name: "USB-C 7-in-1 Field Diagnostic Hub",
      sku: "AV-HUB-USBC",
      category: "Adapters",
      quantity: 2,
      unit: "units",
      min_quantity: 1,
      condition: "Good",
      notes: "HDMI, Gigabit Ethernet, dual SD readers for service laptops.",
      photo_url: null,
      extra_photos: [],
      links: [
        {
          id: "lnk-401",
          label: "Driver & Firmware Downloads",
          url: "https://www.anker.com/support",
          link_type: "Manual",
        },
      ],
      tags: ["usb-c", "diagnostics"],
      created_at: minsAgo(172),
      updated_at: minsAgo(84),
    },
  ];

  const activity: ActivityEntry[] = [
    {
      id: crypto.randomUUID(),
      drawer_id: d3,
      item_id: "22222222-2222-4222-8222-222222222302",
      drawer_code: "PS1-D1",
      action: "quantity_updated",
      summary: "M3 × 4.0mm Brass Heat-Set Inserts set to 18 pcs (below min 25)",
      device_label: "Field iPhone",
      created_at: minsAgo(9),
    },
    {
      id: crypto.randomUUID(),
      drawer_id: d1,
      item_id: "22222222-2222-4222-8222-222222222101",
      drawer_code: "DS1-D1",
      action: "photo_uploaded",
      summary: "Added Layer 2 · Top Removable Tray photo to DS1-D1",
      device_label: "Truck iPad",
      created_at: minsAgo(11),
    },
    {
      id: crypto.randomUUID(),
      drawer_id: d2,
      item_id: "22222222-2222-4222-8222-222222222201",
      drawer_code: "DS1-D2",
      action: "item_updated",
      summary: "Attached Bit Size Chart PDF link to Precision Driver Set",
      device_label: "Shop Desktop",
      created_at: minsAgo(42),
    },
  ];

  return { drawers, drawer_photos, items, activity };
}

let writeQueue = Promise.resolve();

export async function readLocalDatabase(): Promise<LocalDatabase> {
  if (memoryCache) {
    return memoryCache;
  }

  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
    if (Array.isArray(parsed.drawers) && Array.isArray(parsed.items)) {
      memoryCache = {
        drawers: parsed.drawers.map((d) => ({
          ...d,
          compartment: d.compartment || "Bay 1",
        })),
        drawer_photos: Array.isArray(parsed.drawer_photos)
          ? parsed.drawer_photos
          : [],
        items: parsed.items.map((item) => ({
          ...item,
          extra_photos: Array.isArray(item.extra_photos)
            ? item.extra_photos
            : [],
          links: Array.isArray(item.links) ? item.links : [],
        })),
        activity: Array.isArray(parsed.activity) ? parsed.activity : [],
      };
      return memoryCache;
    }
  } catch {
    // Seed fresh database on first run
  }

  const seeded = createSeedDatabase();
  memoryCache = seeded;
  await writeLocalDatabase(seeded);
  return seeded;
}

export async function writeLocalDatabase(db: LocalDatabase): Promise<void> {
  memoryCache = db;
  writeQueue = writeQueue.then(async () => {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tempPath = `${DATA_FILE}.tmp`;
      await fs.writeFile(tempPath, JSON.stringify(db, null, 2), "utf8");
      await fs.rename(tempPath, DATA_FILE);
    } catch {
      // Fall back to in-memory cache if filesystem is read-only
    }
  });
  return writeQueue;
}
