# SpacePlanner — Cozy 2D/3D Room Decor, CAD, AI Scan & Environment Simulator

**SpacePlanner** is a 100% browser-based, serverless 2D/3D room decorating and architectural space planning web application inspired by the warm, tactile aesthetic of **My Dream Setup** and engineered for precision CAD/3D workflows on **GitHub Pages**. Every computation—3D diorama rendering, automatic tabletop prop stacking, chair tuck-in mechanics, door clearance checks, daylight/wind simulation, AI photo scanning, snapshot link sharing, STL generation, and 2D CAD drafting—runs locally in the browser with zero backend infrastructure.

**Live Demo:** https://flight2moon.github.io/SpacePlanner/

---

## Core Features

### 1. Custom Room Dimensions & Arbitrary Polygon Floor Shapes
- Define exact room width, depth, ceiling height, and wall thickness in **`cm` / `m` / `mm`** with automatic area calculation (`m²` and `pyeong`).
- **Custom Floor Shapes (Apartment & Architectural Layouts)**: Switch between Rectangular, L-shape, U-shape, T-shape, and Apartment Entry presets—or enter **Interactive Floor Vertex Edit Mode** to drag corners, split walls by clicking midpoint (`+`) handles, and right-click vertices to delete them.
- Includes 6 ready-to-use room presets: Home Office, Workplace Office, Living Room, Kitchen, Bathroom, and Exhibition Hall.

### 2. Cozy *My Dream Setup* Props, Auto-Stacking & Chair Tuck-In (75+ Items)
- **Cozy Pastel UI & Paint Swatches**: Customize main and RGB/accent colors using curated pastel swatches (Cream, Sakura Pink, Coral Peach, Butter Yellow, Sage Mint, Baby Blue, Lavender, Natural Oak, Walnut, Charcoal) or any custom hex color.
- **Smooth Leading-Digit Dimension Editing**: Smart numeric inputs preserve raw keystrokes while focused so editing dimensions from the first digit never jumps the cursor or prematurely clamps values.
- **Automatic Surface Prop Stacking**: Dragging desktop setups and props (**RGB PC Towers, Ultrawide Monitors, Laptops, Mechanical Keyboards & Deskmats, Speakers, Desk Lamps, Book Stacks, Standing Book Rows, Coffee Mugs, Mini Succulents, Retro Microwaves, Espresso Machines, Toasters**) over desks, tables, bookshelves, wall shelves, kitchen counters, or mini-fridges automatically snaps them onto the top surface—and moving/rotating a desk carries its tabletop setup and tucked-in chairs along with it!
- **Tuck Chair Under Desk / Pull Chair Out**: One-click button (or double-click any chair near a desk in 2D) neatly slides chairs underneath desks/tables or pulls them back out to sitting position without false collision alerts.
- Covers cozy bedrooms, dream desk setups, offices, kitchens, bathrooms, and exhibition halls:
  - **Setup & Decor Props**: RGB PC Case, Ultrawide Monitor, Laptop, Mechanical Keyboard & Deskmat, Bookshelf Speakers, Articulated Desk Lamp, Stacked Books, Standing Book Row, Mug & Coaster, Mini Succulent, Checkered & Round Rugs, Donut Pet Bed, Wall Poster Frame, LED Neon Sign, Acoustic Guitar & Stand.
  - **Desks, Chairs, Living, Storage, Appliances, Kitchen, Bathroom, Exhibition**: 11 Desk/Table types, 9 Chair/Sofa types, Beanbags, Arch Standing Mirrors, Wall Shelves, 5-Tier Decorated Bookshelves, Retro Mini-Fridges, Double-Door Refrigerators, Microwaves, Espresso Machines, Pastel Toasters, Ceiling/Pendant/Spot Lights, Sinks, Stoves, Toilets, Bathtubs, Shower Booths, and Exhibition Showcases.

### 3. Door Swing Simulation & Clearance Interference Detection
- Supports **Single Swing**, **Double**, **Sliding**, **Folding Doors**, and **Windows** with configurable wall placement, hinge side, inward/outward swing, and maximum opening angle.
- Open/close doors interactively in both 2D and 3D (double-click in 2D or use the live slider) with automatic real-time warnings when furniture obstructs a door's swing arc or exits the room boundary.

### 4. Rearrange Mode & Owned Asset Inventory (Clash-of-Clans Style)
- Enter **Rearrange Mode** to stash individual items or recall all placed items into the bottom **Inventory Tray** while preserving their exact customized dimensions and names.
- Click any stashed card to place that exact item back into the floor plan.
- When finalizing rearrangement with unplaced items remaining, a **Leftover Confirmation Modal** alerts you and lets you assign a disposition (**Dispose**, **Store Separately**, **Relocate**, or **Other**) plus custom notes for each leftover item.

### 5. Sunlight, Interior Lighting & Wind Ventilation Simulation
- **Building Compass Orientation**: Set the real-world facing direction (`0°–359°` or presets: South, SE, East, SW, West, North) with a live 2D compass rose.
- **Window Sunlight (Daylighting)**: Time-of-day slider (`06:30–18:48`), timelapse playback, and seasonal solar altitude (**Spring/Autumn**, **Summer**, **Winter**) projecting live 2D floor sun patches and 3D shadows through sun-facing windows and open doors.
- **Interior Lighting**: Toggle real-time 2D radial illumination glows and 3D Three.js `PointLight` + volumetric light cones with **Night Mode** inspection.
- **Wind & Airflow Ventilation**: Configure outdoor wind direction and speed (`1–10 m/s`) to visualize animated 2D streamlines and 3D moving air particles entering inlets, deflecting around tall furniture obstacles, and exiting outlets—with automatic **Cross-Ventilation / Single-Sided / Blocked** diagnostics.

### 6. Client-Side AI Photo 3D Scan & Auto-Placement
- Powered by browser-local **TensorFlow.js (`COCO-SSD`)** with no API keys or server uploads.
- Capture directly from a mobile rear camera or upload a room photo to automatically detect furniture/appliances and project them into the 2D/3D room layout.

### 7. Instant Snapshot Share Links & Optional Live P2P Collaboration
- **One-Click Snapshot Handoff Links (`#share=...`)**: Issue a compressed, self-contained share URL at any moment—no active host or simultaneous connection required. Anyone opening the link immediately sees the previous user's exact room layout and props, continues editing seamlessly, and can issue a fresh link to pass the baton forward.
- **Optional Live P2P Session (`PeerJS` WebRTC)**: Connect a smartphone via QR code / invite code (`SP-XXXX`) for live mobile camera AI scan handoff, with automatic host failover.

### 8. Timestamped 3D STL, High-Res Image & 2D CAD Exports
- **Automatic Timestamped Filenames**: Every exported `.json`, `.stl`, `.png`, `.dxf`, and `.svg` automatically appends `_YYYYMMDD_HHmmss` to the end of the filename so versions never overwrite each other.
- **3D Model (`.stl`)**: Binary millimeter-scale STL export ready for 3D viewers, Blender, or 3D printing (with optional diorama cutaway walls).
- **Rendered Images (`.png`)**: Instant capture of both the 3D diorama viewport and the 2D floor plan.
- **2D CAD Drawings (`.dxf` & `.svg`)**: AutoCAD/LibreCAD-compatible `.dxf` with separated layers (`WALLS`, `DOORS`, `DOOR_SWING`, `WINDOWS`, `FURNITURE`, `DIMENSIONS`, `TEXT`, `LEFTOVER_LIST`) and print-ready vector `.svg`—including an optional toggle to print the **Leftover Items & Disposition Plan Table** below the drawing.
- **Project Backup & Full Backward-Compatible Import (`.json`)**: Timestamped full state export and universal legacy JSON migration—upload via the Export/Save modal or simply drag & drop any `.json` file from earlier SpacePlanner versions directly onto the workspace to seamlessly upgrade and continue editing.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Zustand
- **3D Engine**: Three.js (`OrbitControls`, `STLExporter`)
- **Browser AI**: TensorFlow.js (`@tensorflow/tfjs`, `@tensorflow-models/coco-ssd`)
- **Serverless Collaboration**: PeerJS (WebRTC DataChannels), `qrcode`
- **Deployment**: GitHub Actions → GitHub Pages

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

---

## Deployment on GitHub Pages

1. Push this repository to the `main` branch on GitHub.
2. Open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. The included workflow (`.github/workflows/deploy.yml`) automatically builds and publishes the static site on every push to `main`.
