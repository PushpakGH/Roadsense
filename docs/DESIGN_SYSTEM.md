# Interface system

## Design intent

A restrained field-operations workspace with clear hierarchy and task-oriented pages. Use a warm neutral canvas, white data surfaces, deep green for primary actions, amber for review, red for rejection/high visual-priority indication, compact borders and restrained radius. Avoid generic gradient hero sections, arbitrary KPI decoration, fake people or fabricated district metrics.

## Interaction rules

- Each major task has a separate route and stable left navigation.
- Show data provenance and empty/loading/error states.
- Keep model confidence separate from image-size priority and physical severity.
- GPS wording must describe approximate camera position.
- Confirmation and rejection remain explicit human decisions.
- The browser requests camera/location only after the operator initiates capture; GPS is opt-in.
- Follow reduced-motion preference, preserve keyboard focus, label inputs and controls, keep text with status colors, and attribute map tiles.

## Components

Custom React components and CSS provide the visual system. Leaflet and Lucide remain installed dependencies. Tailwind, shadcn, DaisyUI, Aceternity, Magic UI and Motion Primitives components were not copied: the user-supplied registry files are metadata without pinned versions, and adding multiple style/animation systems would increase risk and visual inconsistency. See `COMPONENT_LIBRARY_REVIEW.md`.