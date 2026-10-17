# Decisions

- Use React/Vite, Tailwind, Leaflet, Express, MongoDB/Mongoose, and FastAPI/Python as requested where practical.
- Keep the MVP local-first; no Redis/BullMQ until a durable queue is needed.
- Treat model availability as a gating item; do not fake inference. Demo data, if included, must be visibly labelled.
- Scope detection to potholes unless a reviewed model supports cracks.
- GPS is optional and camera location is approximate.
