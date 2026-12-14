# SpacePlanner — 2D/3D Floor Plan, CAD, AI Scan & Environment Simulator

**SpacePlanner** is a 100% browser-based, serverless 2D/3D interior & architectural space planning web application designed for seamless deployment on **GitHub Pages**. Every computation—3D rendering, collision detection, door clearance checks, environmental simulation, AI photo scanning, P2P collaboration, STL generation, and 2D CAD drafting—runs locally in the user's browser with zero backend infrastructure.

**Live Demo:** https://flight2moon.github.io/SpacePlanner/

---

## Core Features

### 1. Custom Room Dimensions & Arbitrary Polygon Floor Shapes
- Define exact room width, depth, ceiling height, and wall thickness in **`cm` / `m` / `mm`** with automatic area calculation (`m²` and `pyeong`).
- **Custom Floor Shapes (Apartment & Architectural Layouts)**: Switch between Rectangular, L-shape, U-shape, T-shape, and Apartment Entry presets—or enter **Interactive Floor Vertex Edit Mode** to drag corners, split walls by clicking midpoint (`+`) handles, and right-click vertices to delete them.
- Includes 6 ready-to-use room presets: Home Office, Workplace Office, Living Room, Kitchen, Bathroom, and Exhibition Hall.

### 2. Precision Furniture Placement, Auto-Naming & Comprehensive Catalog (55+ Items)
- Customize exact **Width × Depth × Height**, **X / Z position**, **floor elevation (Y)**, **rotation**, and **color** for every placed object, or create custom-dimension boxes on the fly.
- **Optional Custom Naming + Automatic Sequential Numbering**: Enter a name before placing, or leave it blank to auto-assign non-colliding labels (`Desk 1`, `Chair 1`, `Chair 2`, etc.).
- Covers homes, offices, kitchens, bathrooms, and commercial exhibition halls:
  - **Desks & Tables (11 types)**: Standard, Wide, L-shape Corner, Standing Motion Desk, Gaming Desk, Conference Table, Dining Table, Round Table, Bar Table, Folding Desk, Reception Counter.
  - **Chairs & Sofas (9 types)**: Ergonomic Office Chair, Gaming Chair, Dining Chair, Stool, Lounge Armchair, Bench, 2-Seater / 3-Seater / L-Shape Couch Sofas.
  - **Lighting, Living, Storage, Appliances, Kitchen, Bathroom, Exhibition**: Ceiling LED Lights, Pendant Lights, Spotlights, Floor Lamps, Beds, Bookshelves, Wardrobes, Partitions, TVs, Refrigerators, Washers, Air Conditioners, Printers, Sinks, Stoves, Toilets, Bathtubs, Shower Booths, Exhibition Booths, Glass Showcases, Whiteboards, Kiosks, and Plants.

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

### 7. Serverless Real-Time P2P Collaboration (Invite Code, Link & QR Code)
- Built on **WebRTC (`PeerJS`)**—start a session to generate a short invite code (`SP-XXXX`), shareable URL, and scannable **QR Code**.
- Scan the QR code on a smartphone to run mobile AI photo scans that sync instantly to your desktop browser in real time.

### 8. 3D STL, High-Res Image & 2D CAD Exports
- **3D Model (`.stl`)**: Binary millimeter-scale STL export ready for 3D viewers, Blender, or 3D printing (with optional cutaway walls).
- **Rendered Images (`.png`)**: Instant capture of both the 3D viewport and the 2D floor plan.
- **2D CAD Drawings (`.dxf` & `.svg`)**: AutoCAD/LibreCAD-compatible `.dxf` with separated layers (`WALLS`, `DOORS`, `DOOR_SWING`, `WINDOWS`, `FURNITURE`, `DIMENSIONS`, `TEXT`, `LEFTOVER_LIST`) and print-ready vector `.svg`—including an optional toggle to print the **Leftover Items & Disposition Plan Table** below the drawing.
- **Project Backup (`.json`)**: Full state export and import.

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
