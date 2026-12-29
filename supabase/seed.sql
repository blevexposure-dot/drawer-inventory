-- ============================================================================
-- Seed Data for Utility Truck DrawerIndex (Optional)
-- Populates 4 utility truck compartment drawers, multi-layer photos, tools, and links.
-- Run after 001_inventory_schema.sql and 002_utility_truck_layers_and_links.sql.
-- ============================================================================

insert into public.drawers (code, name, compartment, location, zone, description, sort_order)
values
  ('DS1-D1', 'Power Tools & Electrical Diagnostics', 'Bay 1 · Front Vertical', 'Drawer 1 (Top + Lower Foam)', 'Driver Side', 'Cordless impact driver, True-RMS multimeter, insulated strippers, and spare battery packs layered in dual foam trays.', 1),
  ('DS1-D2', 'Precision Drivers, Calipers & Hex Keys', 'Bay 1 · Front Vertical', 'Drawer 2 (Mid)', 'Driver Side', 'Anodized precision drivers, 150mm digital caliper, ball-end metric hex keys, and ceramic ESD tweezers.', 2),
  ('PS1-D1', 'Stainless Fasteners & Brass Inserts', 'Bay 1 · Front Horizontal', 'Drawer 1 (Divider Tray)', 'Passenger Side', 'M3–M6 stainless socket cap screws, heat-set brass inserts, locknuts, and split washers sorted by compartment.', 3),
  ('RB-D1', 'Low-Voltage Cables, Testing & Adapters', 'Rear Slide-Out Bed', 'Drawer 1 (Left Side)', 'Rear Bed', 'Shielded patch cables, USB-C diagnostic hubs, BNC/TRS adapters, and microSD logger cards.', 4)
on conflict (code) do nothing;

with d as (select id, code from public.drawers)
insert into public.items (drawer_id, name, sku, category, quantity, unit, min_quantity, condition, notes, tags)
select d.id, v.name, v.sku, v.category, v.quantity, v.unit, v.min_quantity, v.condition, v.notes, v.tags
from d
join (values
  ('DS1-D1', '20V Brushless Impact Driver', 'PWR-IMP-20V', 'Power Tools', 1, 'unit', 1, 'Good', 'Stored in Layer 2 lower foam cutout. 1/4" quick-release hex chuck.', array['cordless', '20v', 'layer-2']),
  ('DS1-D1', 'True-RMS Clamp & Digital Multimeter', 'TST-DMM-RMS', 'Electrical Testing', 1, 'unit', 1, 'Good', 'CAT III 600V rated. Verify test lead fuses monthly.', array['multimeter', 'diagnostics', 'layer-2']),
  ('DS1-D1', '5.0Ah Lithium Battery Pack', 'PWR-BAT-5AH', 'Batteries', 3, 'packs', 2, 'Good', 'Rotate charged packs after each service call.', array['battery', '20v']),
  ('DS1-D1', '1000V Insulated Wire Stripper', 'ELC-STR-1KV', 'Hand Tools', 1, 'pcs', 1, 'New', 'VDE rated for 10–22 AWG copper conductors.', array['vde', 'electrical']),
  ('DS1-D2', 'Anodized Precision Driver Set (9-pc)', 'TL-DRV-09', 'Drivers', 1, 'set', 1, 'Good', 'PH000, PH00, T5, T6, T8, and slotted bits in custom foam.', array['precision', 'torx']),
  ('DS1-D2', 'Digital Vernier Caliper 150mm', 'TL-CAL-150', 'Metrology', 1, 'unit', 1, 'Good', '0.01mm resolution. Spare LR44 battery taped inside lid.', array['measuring', 'metric']),
  ('DS1-D2', 'Brass Metric Hex Key Set', 'TL-HEX-BR', 'Wrenches', 1, 'set', 1, 'New', '1.5mm to 6mm non-marring ball-end hex keys.', array['hex', 'metric']),
  ('PS1-D1', 'M3 x 10mm Socket Head Cap Screw', 'FST-M3-10', 'Fasteners', 85, 'pcs', 30, 'New', '304 stainless steel, DIN 912 hex socket.', array['m3', 'stainless']),
  ('PS1-D1', 'M3 x 4.0mm Brass Heat-Set Inserts', 'FST-INS-M34', 'Fasteners', 18, 'pcs', 25, 'Needs Restock', 'Knurled brass inserts — reorder 200-pack before Friday run.', array['m3', 'brass', 'restock']),
  ('PS1-D1', 'M3 Nyloc Locknut', 'FST-NUT-M3L', 'Fasteners', 64, 'pcs', 25, 'New', 'Vibration-resistant nylon insert locknuts.', array['m3', 'nyloc']),
  ('RB-D1', 'Braided Shielded XLR Patch Cable (2m)', 'AV-XLR-2M', 'Cables', 2, 'cables', 2, 'Good', 'Velcro tied in rear slide-out tray.', array['xlr', 'shielded']),
  ('RB-D1', 'USB-C 7-in-1 Field Diagnostic Hub', 'AV-HUB-USBC', 'Adapters', 2, 'units', 1, 'Good', 'HDMI, Gigabit Ethernet, dual SD readers for field laptops.', array['usb-c', 'diagnostics'])
) as v(drawer_code, name, sku, category, quantity, unit, min_quantity, condition, notes, tags)
on d.code = v.drawer_code
where not exists (
  select 1 from public.items i where i.drawer_id = d.id and i.sku = v.sku
);

with i as (select id, sku from public.items)
insert into public.item_links (item_id, label, url, link_type)
select i.id, v.label, v.url, v.link_type
from i
join (values
  ('PWR-IMP-20V', 'Owner Manual & Exploded Parts', 'https://www.dewalt.com/support', 'Manual'),
  ('PWR-IMP-20V', 'Replacement Belt Hook & Chuck Kit', 'https://www.grainger.com', 'Reorder'),
  ('TST-DMM-RMS', 'Calibration & Safety Spec Sheet', 'https://www.fluke.com/en-us/support/manuals', 'Spec Sheet'),
  ('FST-INS-M34', 'Reorder 200-Pack on McMaster-Carr', 'https://www.mcmaster.com/heat-set-inserts/', 'Reorder')
) as v(sku, label, url, link_type)
on i.sku = v.sku
where not exists (
  select 1 from public.item_links l where l.item_id = i.id and l.url = v.url
);
